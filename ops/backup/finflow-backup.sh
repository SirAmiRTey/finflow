#!/usr/bin/env bash
# FinFlow encrypted off-site PostgreSQL backup script (INF-11).
#
# Dependencies: bash, docker, age, sha256sum, curl (optional alerts),
#               and either aws/rclone (BACKUP_TARGET=s3) or rsync/scp + ssh (BACKUP_TARGET=ssh).
# Optional: pg_restore on host (otherwise executed inside PG_CONTAINER).
#
# Public-repo safe: contains zero hosts, credentials, or secrets.
# All environment-specific values are loaded from an env file (mode 600).

set -Eeuo pipefail
umask 077

SCRIPT_NAME="$(basename -- "${BASH_SOURCE[0]}")"
ENV_FILE="${BACKUP_ENV_FILE:-/etc/finflow/backup.env}"
DRY_RUN=0
WORK_DIR=""
ALERT_SENT=0
BACKUP_STAGE="init"
TIMESTAMP="$(date -u +%Y%m%dT%H%M%SZ)"
UTC_DOW="$(date -u +%u)"   # 1=Mon .. 7=Sun
UTC_DOM="$(date -u +%d)"   # 01 .. 31

log() {
    local level="$1"
    shift
    printf '%s [%s] [%s] %s\n' "$(date -u +%Y-%m-%dT%H:%M:%SZ)" "$SCRIPT_NAME" "$level" "$*" >&2
}

die() {
    log "ERROR" "$*"
    exit 1
}

usage() {
    cat <<EOF
Usage: ${SCRIPT_NAME} [--env-file PATH] [--dry-run] [--help]

Options:
  --env-file PATH  Path to backup env file (default: BACKUP_ENV_FILE or /etc/finflow/backup.env)
  --dry-run        Validate configuration and print planned actions without dumping/uploading
  --help           Show this help message
EOF
}

parse_args() {
    while [[ $# -gt 0 ]]; do
        case "$1" in
            --env-file)
                [[ $# -ge 2 ]] || die "--env-file requires a path argument"
                ENV_FILE="$2"
                shift 2
                ;;
            --dry-run)
                DRY_RUN=1
                shift
                ;;
            --help|-h)
                usage
                exit 0
                ;;
            *)
                die "Unknown argument: $1"
                ;;
        esac
    done
}

require_cmd() {
    local cmd="$1"
    command -v "$cmd" >/dev/null 2>&1 || die "Required command not found: $cmd"
}

check_env_file_perms() {
    local file="$1"
    local mode
    if mode="$(stat -c '%a' -- "$file" 2>/dev/null)"; then
        case "$mode" in
            600|400) ;;
            *)
                if [[ "${ALLOW_INSECURE_ENV_FILE:-0}" != "1" ]]; then
                    die "Env file $file has insecure permissions ($mode); run: chmod 600 $file"
                fi
                log "WARN" "Env file $file has permissions ($mode); recommended: 600"
                ;;
        esac
    fi
}

load_env_file() {
    [[ -f "$ENV_FILE" ]] || die "Env file not found: $ENV_FILE (copy finflow-backup.env.example and chmod 600)"
    [[ -r "$ENV_FILE" ]] || die "Env file is not readable: $ENV_FILE"
    check_env_file_perms "$ENV_FILE"
    # shellcheck disable=SC1090
    source "$ENV_FILE"
}

send_webhook_alert() {
    local status="$1"
    local message="$2"

    if ! command -v curl >/dev/null 2>&1; then
        return 0
    fi

    if [[ -n "${HEALTHCHECK_URL:-}" ]]; then
        local hc_url="${HEALTHCHECK_URL%/}"
        if [[ "$status" == "fail" ]]; then
            hc_url="${hc_url}/fail"
        fi
        curl --silent --show-error --fail --max-time 10 --retry 2 \
            --data-raw "$message" "$hc_url" >/dev/null 2>&1 || \
            log "WARN" "Failed to ping HEALTHCHECK_URL"
    fi

    if [[ -n "${TELEGRAM_BOT_TOKEN:-}" && -n "${TELEGRAM_CHAT_ID:-}" ]]; then
        if [[ "$status" == "fail" || "${NOTIFY_ON_SUCCESS:-false}" == "true" ]]; then
            local tg_url="https://api.telegram.org/bot${TELEGRAM_BOT_TOKEN}/sendMessage"
            curl --silent --show-error --fail --max-time 10 --retry 2 \
                -X POST "$tg_url" \
                --data-urlencode "chat_id=${TELEGRAM_CHAT_ID}" \
                --data-urlencode "text=${message}" \
                --data-urlencode "disable_web_page_preview=true" >/dev/null 2>&1 || \
                log "WARN" "Failed to send Telegram notification"
        fi
    fi
}

on_err() {
    local line="$1"
    log "ERROR" "Command failed at line ${line} during stage '${BACKUP_STAGE}'"
}

cleanup() {
    local exit_code=$?
    set +e

    if [[ -n "$WORK_DIR" && -d "$WORK_DIR" ]]; then
        rm -rf -- "$WORK_DIR"
    fi

    if [[ "$DRY_RUN" -eq 0 && "$exit_code" -ne 0 && "$ALERT_SENT" -eq 0 ]]; then
        ALERT_SENT=1
        send_webhook_alert "fail" "FinFlow backup FAILED (stage=${BACKUP_STAGE}, exit=${exit_code}, ts=${TIMESTAMP})"
    fi

    exit "$exit_code"
}

trap 'on_err "$LINENO"' ERR
trap cleanup EXIT

validate_config() {
    BACKUP_STAGE="validate_config"

    PG_CONTAINER="${PG_CONTAINER:-finflow_postgres}"
    BACKUP_TARGET="${BACKUP_TARGET:-}"
    RETENTION_DAILY="${RETENTION_DAILY:-7}"
    RETENTION_WEEKLY="${RETENTION_WEEKLY:-4}"
    RETENTION_MONTHLY="${RETENTION_MONTHLY:-3}"
    LOCAL_RETENTION_DAYS="${LOCAL_RETENTION_DAYS:-7}"
    WEEKLY_DAY_UTC="${WEEKLY_DAY_UTC:-7}"
    MONTHLY_DAY_UTC="${MONTHLY_DAY_UTC:-01}"

    [[ "$BACKUP_TARGET" == "s3" || "$BACKUP_TARGET" == "ssh" ]] || \
        die "BACKUP_TARGET must be 's3' or 'ssh' (got: '${BACKUP_TARGET}')"

    [[ "$RETENTION_DAILY" =~ ^[0-9]+$ && "$RETENTION_DAILY" -ge 1 ]] || \
        die "RETENTION_DAILY must be a positive integer"
    [[ "$RETENTION_WEEKLY" =~ ^[0-9]+$ && "$RETENTION_WEEKLY" -ge 1 ]] || \
        die "RETENTION_WEEKLY must be a positive integer"
    [[ "$RETENTION_MONTHLY" =~ ^[0-9]+$ && "$RETENTION_MONTHLY" -ge 1 ]] || \
        die "RETENTION_MONTHLY must be a positive integer"
    [[ "$LOCAL_RETENTION_DAYS" =~ ^[0-9]+$ && "$LOCAL_RETENTION_DAYS" -ge 1 ]] || \
        die "LOCAL_RETENTION_DAYS must be a positive integer"

    if [[ -z "${AGE_RECIPIENT:-}" && -z "${AGE_RECIPIENTS_FILE:-}" ]]; then
        die "Either AGE_RECIPIENT or AGE_RECIPIENTS_FILE must be set (symmetric passphrases are disallowed)"
    fi
    if [[ -n "${AGE_RECIPIENTS_FILE:-}" ]]; then
        [[ -f "$AGE_RECIPIENTS_FILE" && -r "$AGE_RECIPIENTS_FILE" ]] || \
            die "AGE_RECIPIENTS_FILE is missing or unreadable: $AGE_RECIPIENTS_FILE"
    fi

    if [[ "$BACKUP_TARGET" == "s3" ]]; then
        [[ -n "${S3_BUCKET:-}" ]] || die "S3_BUCKET is required when BACKUP_TARGET=s3"
        S3_PREFIX="${S3_PREFIX:-finflow}"
        S3_PREFIX="${S3_PREFIX#/}"
        S3_PREFIX="${S3_PREFIX%/}"
        if [[ -z "${S3_TOOL:-}" ]]; then
            if command -v aws >/dev/null 2>&1; then
                S3_TOOL="aws"
            elif command -v rclone >/dev/null 2>&1; then
                S3_TOOL="rclone"
            else
                die "No S3 client found; install 'aws' or 'rclone' and optionally set S3_TOOL"
            fi
        fi
        [[ "$S3_TOOL" == "aws" || "$S3_TOOL" == "rclone" ]] || \
            die "S3_TOOL must be 'aws' or 'rclone'"
        require_cmd "$S3_TOOL"
    else
        [[ -n "${SSH_TARGET:-}" ]] || die "SSH_TARGET is required when BACKUP_TARGET=ssh"
        [[ -n "${SSH_REMOTE_DIR:-}" ]] || die "SSH_REMOTE_DIR is required when BACKUP_TARGET=ssh"
        SSH_PORT="${SSH_PORT:-22}"
        SSH_REMOTE_DIR="${SSH_REMOTE_DIR%/}"
        if [[ -z "${SSH_TOOL:-}" ]]; then
            if command -v rsync >/dev/null 2>&1; then
                SSH_TOOL="rsync"
            elif command -v scp >/dev/null 2>&1; then
                SSH_TOOL="scp"
            else
                die "No SSH transfer tool found; install 'rsync' or 'scp'"
            fi
        fi
        [[ "$SSH_TOOL" == "rsync" || "$SSH_TOOL" == "scp" ]] || \
            die "SSH_TOOL must be 'rsync' or 'scp'"
        require_cmd ssh
        require_cmd "$SSH_TOOL"
    fi

    if [[ "$DRY_RUN" -eq 0 ]]; then
        require_cmd docker
        require_cmd age
        require_cmd sha256sum
    fi
}

resolve_pg_creds() {
    BACKUP_STAGE="resolve_pg_creds"

    if [[ -z "${PG_DB:-}" ]]; then
        PG_DB="$(docker exec "$PG_CONTAINER" printenv POSTGRES_DB)" || \
            die "Failed to read POSTGRES_DB from container '$PG_CONTAINER'"
    fi
    if [[ -z "${PG_USER:-}" ]]; then
        PG_USER="$(docker exec "$PG_CONTAINER" printenv POSTGRES_USER)" || \
            die "Failed to read POSTGRES_USER from container '$PG_CONTAINER'"
    fi
    [[ -n "$PG_DB" ]] || die "PG_DB is empty"
    [[ -n "$PG_USER" ]] || die "PG_USER is empty"
}

verify_dump() {
    local dump_file="$1"
    BACKUP_STAGE="verify_dump"

    [[ -s "$dump_file" ]] || die "Dump file is missing or zero bytes: $dump_file"

    local toc_count
    if command -v pg_restore >/dev/null 2>&1; then
        toc_count="$(pg_restore --list "$dump_file" | wc -l)"
    else
        toc_count="$(docker exec -i "$PG_CONTAINER" pg_restore --list < "$dump_file" | wc -l)"
    fi
    [[ "$toc_count" -gt 0 ]] || die "pg_restore --list produced no entries for $dump_file"
    log "INFO" "Dump verified (TOC entries=${toc_count}, bytes=$(stat -c '%s' -- "$dump_file"))"
}

encrypt_dump() {
    local dump_file="$1"
    local encrypted_file="$2"
    BACKUP_STAGE="encrypt_dump"

    local -a age_args=(--encrypt)
    if [[ -n "${AGE_RECIPIENTS_FILE:-}" ]]; then
        age_args+=(--recipients-file "$AGE_RECIPIENTS_FILE")
    else
        age_args+=(--recipient "$AGE_RECIPIENT")
    fi
    age_args+=(--output "$encrypted_file" "$dump_file")

    age "${age_args[@]}"
    [[ -s "$encrypted_file" ]] || die "Encrypted archive is missing or zero bytes: $encrypted_file"
    log "INFO" "Encrypted with age (bytes=$(stat -c '%s' -- "$encrypted_file"))"
}

s3_base_uri() {
    local bucket="${S3_BUCKET%/}"
    if [[ "$S3_TOOL" == "aws" ]]; then
        if [[ "$bucket" != s3://* ]]; then
            bucket="s3://${bucket}"
        fi
    fi
    if [[ -n "$S3_PREFIX" ]]; then
        printf '%s/%s' "$bucket" "$S3_PREFIX"
    else
        printf '%s' "$bucket"
    fi
}

s3_aws_opts() {
    local -n out_ref="$1"
    out_ref=()
    if [[ -n "${S3_ENDPOINT_URL:-}" ]]; then
        out_ref+=(--endpoint-url "$S3_ENDPOINT_URL")
    fi
}

upload_s3_tier() {
    local tier="$1"
    local enc_file="$2"
    local sha_file="$3"
    local base_name="$4"
    local dest_prefix
    dest_prefix="$(s3_base_uri)/${tier}"

    if [[ "$S3_TOOL" == "aws" ]]; then
        local -a aws_opts=()
        s3_aws_opts aws_opts
        aws s3 cp "${aws_opts[@]}" --only-show-errors "$enc_file" "${dest_prefix}/${base_name}"
        aws s3 cp "${aws_opts[@]}" --only-show-errors "$sha_file" "${dest_prefix}/${base_name}.sha256"
    else
        rclone copyto "$enc_file" "${dest_prefix}/${base_name}"
        rclone copyto "$sha_file" "${dest_prefix}/${base_name}.sha256"
    fi
    log "INFO" "Uploaded to S3 tier '${tier}': ${base_name}"
}

prune_s3_tier() {
    local tier="$1"
    local keep="$2"
    local dest_prefix
    dest_prefix="$(s3_base_uri)/${tier}"
    local -a files=()

    if [[ "$S3_TOOL" == "aws" ]]; then
        local -a aws_opts=()
        s3_aws_opts aws_opts
        mapfile -t files < <(
            aws s3 ls "${aws_opts[@]}" "${dest_prefix}/" 2>/dev/null \
                | awk '{print $NF}' \
                | grep -E '^finflow_.*\.dump\.age$' \
                | sort -r || true
        )
        local idx
        for ((idx = keep; idx < ${#files[@]}; idx++)); do
            aws s3 rm "${aws_opts[@]}" --only-show-errors "${dest_prefix}/${files[$idx]}"
            aws s3 rm "${aws_opts[@]}" --only-show-errors "${dest_prefix}/${files[$idx]}.sha256" || true
            log "INFO" "Pruned S3 ${tier}: ${files[$idx]}"
        done
    else
        mapfile -t files < <(
            rclone lsf --files-only "${dest_prefix}" 2>/dev/null \
                | grep -E '^finflow_.*\.dump\.age$' \
                | sort -r || true
        )
        local idx
        for ((idx = keep; idx < ${#files[@]}; idx++)); do
            rclone deletefile "${dest_prefix}/${files[$idx]}"
            rclone deletefile "${dest_prefix}/${files[$idx]}.sha256" 2>/dev/null || true
            log "INFO" "Pruned S3 ${tier}: ${files[$idx]}"
        done
    fi
}

build_ssh_opts() {
    local -n out_ref="$1"
    out_ref=(-p "$SSH_PORT" -o BatchMode=yes -o StrictHostKeyChecking=accept-new -o ConnectTimeout=15)
    if [[ -n "${SSH_IDENTITY_FILE:-}" ]]; then
        out_ref+=(-i "$SSH_IDENTITY_FILE")
    fi
}

upload_ssh_tier() {
    local tier="$1"
    local enc_file="$2"
    local sha_file="$3"
    local base_name="$4"
    local remote_tier_dir="${SSH_REMOTE_DIR}/${tier}"

    local -a ssh_opts=()
    build_ssh_opts ssh_opts

    ssh "${ssh_opts[@]}" "$SSH_TARGET" "mkdir -p -- '${remote_tier_dir}'"

    if [[ "$SSH_TOOL" == "rsync" ]]; then
        local rsh_cmd="ssh -p ${SSH_PORT} -o BatchMode=yes -o StrictHostKeyChecking=accept-new -o ConnectTimeout=15"
        if [[ -n "${SSH_IDENTITY_FILE:-}" ]]; then
            rsh_cmd="${rsh_cmd} -i ${SSH_IDENTITY_FILE}"
        fi
        rsync -az --protect-args -e "$rsh_cmd" "$enc_file" "$sha_file" "${SSH_TARGET}:${remote_tier_dir}/"
    else
        local -a scp_opts=(-P "$SSH_PORT" -o BatchMode=yes -o StrictHostKeyChecking=accept-new -o ConnectTimeout=15)
        if [[ -n "${SSH_IDENTITY_FILE:-}" ]]; then
            scp_opts+=(-i "$SSH_IDENTITY_FILE")
        fi
        scp "${scp_opts[@]}" "$enc_file" "$sha_file" "${SSH_TARGET}:${remote_tier_dir}/"
    fi
    log "INFO" "Uploaded to SSH tier '${tier}': ${base_name}"
}

prune_ssh_tier() {
    local tier="$1"
    local keep="$2"
    local remote_tier_dir="${SSH_REMOTE_DIR}/${tier}"

    local -a ssh_opts=()
    build_ssh_opts ssh_opts

    local -a files=()
    mapfile -t files < <(
        ssh "${ssh_opts[@]}" "$SSH_TARGET" \
            "ls -1 -- '${remote_tier_dir}' 2>/dev/null || true" \
            | grep -E '^finflow_.*\.dump\.age$' \
            | sort -r || true
    )
    local idx
    for ((idx = keep; idx < ${#files[@]}; idx++)); do
        ssh "${ssh_opts[@]}" "$SSH_TARGET" \
            "rm -f -- '${remote_tier_dir}/${files[$idx]}' '${remote_tier_dir}/${files[$idx]}.sha256'"
        log "INFO" "Pruned SSH ${tier}: ${files[$idx]}"
    done
}

save_and_prune_local() {
    local enc_file="$1"
    local sha_file="$2"
    local base_name="$3"

    [[ -n "${LOCAL_BACKUP_DIR:-}" ]] || return 0
    BACKUP_STAGE="local_retention"

    mkdir -p -- "$LOCAL_BACKUP_DIR"
    chmod 700 -- "$LOCAL_BACKUP_DIR"
    cp -- "$enc_file" "${LOCAL_BACKUP_DIR}/${base_name}"
    cp -- "$sha_file" "${LOCAL_BACKUP_DIR}/${base_name}.sha256"

    find "$LOCAL_BACKUP_DIR" -maxdepth 1 -type f \
        \( -name 'finflow_*.dump.age' -o -name 'finflow_*.dump.age.sha256' \) \
        -mtime +"$LOCAL_RETENTION_DAYS" -delete
    log "INFO" "Saved local encrypted copy and pruned files older than ${LOCAL_RETENTION_DAYS}d"
}

main() {
    parse_args "$@"
    load_env_file
    validate_config

    local -a tiers=("daily")
    if [[ "$UTC_DOW" == "$WEEKLY_DAY_UTC" ]]; then
        tiers+=("weekly")
    fi
    if [[ "$UTC_DOM" == "$MONTHLY_DAY_UTC" ]]; then
        tiers+=("monthly")
    fi

    if [[ "$DRY_RUN" -eq 1 ]]; then
        log "INFO" "DRY RUN OK: container=${PG_CONTAINER}, target=${BACKUP_TARGET}, tiers=${tiers[*]}, retention=${RETENTION_DAILY}d/${RETENTION_WEEKLY}w/${RETENTION_MONTHLY}m"
        exit 0
    fi

    resolve_pg_creds

    WORK_DIR="$(mktemp -d -t finflow-backup.XXXXXX)"
    chmod 700 -- "$WORK_DIR"

    local base_name="finflow_${PG_DB}_${TIMESTAMP}.dump.age"
    local dump_file="${WORK_DIR}/finflow_${PG_DB}_${TIMESTAMP}.dump"
    local enc_file="${WORK_DIR}/${base_name}"
    local sha_file="${WORK_DIR}/${base_name}.sha256"

    BACKUP_STAGE="pg_dump"
    log "INFO" "Starting pg_dump from container '${PG_CONTAINER}' (db=${PG_DB})"
    docker exec "$PG_CONTAINER" \
        pg_dump --format=custom --no-owner --no-acl -U "$PG_USER" -d "$PG_DB" \
        > "$dump_file"

    verify_dump "$dump_file"
    encrypt_dump "$dump_file" "$enc_file"

    BACKUP_STAGE="checksum"
    (cd -- "$WORK_DIR" && sha256sum -- "$base_name" > "$sha_file")

    # Remove plaintext dump as soon as encrypted copy and checksum exist.
    rm -f -- "$dump_file"

    BACKUP_STAGE="upload"
    local tier
    for tier in "${tiers[@]}"; do
        if [[ "$BACKUP_TARGET" == "s3" ]]; then
            upload_s3_tier "$tier" "$enc_file" "$sha_file" "$base_name"
        else
            upload_ssh_tier "$tier" "$enc_file" "$sha_file" "$base_name"
        fi
    done

    BACKUP_STAGE="retention"
    if [[ "$BACKUP_TARGET" == "s3" ]]; then
        prune_s3_tier "daily" "$RETENTION_DAILY"
        prune_s3_tier "weekly" "$RETENTION_WEEKLY"
        prune_s3_tier "monthly" "$RETENTION_MONTHLY"
    else
        prune_ssh_tier "daily" "$RETENTION_DAILY"
        prune_ssh_tier "weekly" "$RETENTION_WEEKLY"
        prune_ssh_tier "monthly" "$RETENTION_MONTHLY"
    fi

    save_and_prune_local "$enc_file" "$sha_file" "$base_name"

    BACKUP_STAGE="done"
    ALERT_SENT=1
    local msg="FinFlow backup OK (db=${PG_DB}, tiers=${tiers[*]}, file=${base_name})"
    log "INFO" "$msg"
    send_webhook_alert "ok" "$msg"
}

main "$@"
