#!/usr/bin/env bash
# FinFlow encrypted backup restore-drill script (INF-12).
#
# Decrypts the latest (or specified) age-encrypted custom-format dump into an
# ephemeral isolated postgres:16-alpine container, restores it, asserts
# finflow.alembic_version and row counts for core tables, and tears down the
# temporary container and files unconditionally via trap.
#
# Public-repo safe: contains zero hosts, credentials, or secrets.

set -Eeuo pipefail
umask 077

SCRIPT_NAME="$(basename -- "${BASH_SOURCE[0]}")"
ENV_FILE="${BACKUP_ENV_FILE:-/etc/finflow/backup.env}"
BACKUP_FILE_OVERRIDE=""
DRY_RUN=0
WORK_DIR=""
TMP_CONTAINER=""
ALERT_SENT=0
DRILL_STAGE="init"
TIMESTAMP="$(date -u +%Y%m%dT%H%M%SZ)"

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
Usage: ${SCRIPT_NAME} [--env-file PATH] [--backup-file PATH] [--dry-run] [--help]

Options:
  --env-file PATH     Path to backup env file (default: BACKUP_ENV_FILE or /etc/finflow/backup.env)
  --backup-file PATH  Restore a specific local .dump.age file instead of downloading latest
  --dry-run           Validate configuration and print planned actions without running Docker
  --help              Show this help message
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
            --backup-file)
                [[ $# -ge 2 ]] || die "--backup-file requires a path argument"
                BACKUP_FILE_OVERRIDE="$2"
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

check_file_perms() {
    local file="$1"
    local mode
    if mode="$(stat -c '%a' -- "$file" 2>/dev/null)"; then
        case "$mode" in
            600|400) ;;
            *)
                if [[ "${ALLOW_INSECURE_ENV_FILE:-0}" != "1" ]]; then
                    die "File $file has insecure permissions ($mode); run: chmod 600 $file"
                fi
                log "WARN" "File $file has permissions ($mode); recommended: 600"
                ;;
        esac
    fi
}

load_env_file() {
    [[ -f "$ENV_FILE" ]] || die "Env file not found: $ENV_FILE (copy finflow-backup.env.example and chmod 600)"
    [[ -r "$ENV_FILE" ]] || die "Env file is not readable: $ENV_FILE"
    check_file_perms "$ENV_FILE"
    # shellcheck disable=SC1090
    source "$ENV_FILE"
}

send_webhook_alert() {
    local status="$1"
    local message="$2"

    if ! command -v curl >/dev/null 2>&1; then
        return 0
    fi

    if [[ -n "${RESTORE_HEALTHCHECK_URL:-}" ]]; then
        local hc_url="${RESTORE_HEALTHCHECK_URL%/}"
        if [[ "$status" == "fail" ]]; then
            hc_url="${hc_url}/fail"
        fi
        curl --silent --show-error --fail --max-time 10 --retry 2 \
            --data-raw "$message" "$hc_url" >/dev/null 2>&1 || \
            log "WARN" "Failed to ping RESTORE_HEALTHCHECK_URL"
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
    log "ERROR" "Command failed at line ${line} during stage '${DRILL_STAGE}'"
}

cleanup() {
    local exit_code=$?
    set +e

    if [[ -n "$TMP_CONTAINER" ]]; then
        docker rm -f -- "$TMP_CONTAINER" >/dev/null 2>&1 || true
    fi

    if [[ -n "$WORK_DIR" && -d "$WORK_DIR" ]]; then
        rm -rf -- "$WORK_DIR"
    fi

    if [[ "$DRY_RUN" -eq 0 && "$exit_code" -ne 0 && "$ALERT_SENT" -eq 0 ]]; then
        ALERT_SENT=1
        send_webhook_alert "fail" "FinFlow restore drill FAILED (stage=${DRILL_STAGE}, exit=${exit_code}, ts=${TIMESTAMP})"
    fi

    exit "$exit_code"
}

trap 'on_err "$LINENO"' ERR
trap cleanup EXIT

validate_config() {
    DRILL_STAGE="validate_config"

    RESTORE_PG_IMAGE="${RESTORE_PG_IMAGE:-postgres:16-alpine}"
    RESTORE_PG_USER="${RESTORE_PG_USER:-restore_check}"
    RESTORE_PG_DB="${RESTORE_PG_DB:-finflow_restore_check}"
    RESTORE_WAIT_SECONDS="${RESTORE_WAIT_SECONDS:-60}"
    MIN_USERS="${MIN_USERS:-0}"
    MIN_ACCOUNTS="${MIN_ACCOUNTS:-0}"
    MIN_TRANSACTIONS="${MIN_TRANSACTIONS:-0}"
    MIN_LEDGER_ENTRIES="${MIN_LEDGER_ENTRIES:-0}"

    [[ -n "${AGE_IDENTITY_FILE:-}" ]] || \
        die "AGE_IDENTITY_FILE is required to decrypt backups for the restore drill"
    [[ -f "$AGE_IDENTITY_FILE" && -r "$AGE_IDENTITY_FILE" ]] || \
        die "AGE_IDENTITY_FILE is missing or unreadable: $AGE_IDENTITY_FILE"
    check_file_perms "$AGE_IDENTITY_FILE"

    if [[ -n "$BACKUP_FILE_OVERRIDE" ]]; then
        [[ -f "$BACKUP_FILE_OVERRIDE" && -r "$BACKUP_FILE_OVERRIDE" ]] || \
            die "Backup file override not found or unreadable: $BACKUP_FILE_OVERRIDE"
    else
        BACKUP_TARGET="${BACKUP_TARGET:-}"
        [[ "$BACKUP_TARGET" == "s3" || "$BACKUP_TARGET" == "ssh" ]] || \
            die "BACKUP_TARGET must be 's3' or 'ssh' when --backup-file is not specified"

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
                    die "No S3 client found; install 'aws' or 'rclone'"
                fi
            fi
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
            require_cmd ssh
            require_cmd "$SSH_TOOL"
        fi
    fi

    if [[ "$DRY_RUN" -eq 0 ]]; then
        require_cmd docker
        require_cmd age
        require_cmd sha256sum
    fi
}

s3_base_uri() {
    local bucket="${S3_BUCKET%/}"
    if [[ "$S3_TOOL" == "aws" && "$bucket" != s3://* ]]; then
        bucket="s3://${bucket}"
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

build_ssh_opts() {
    local -n out_ref="$1"
    out_ref=(-p "$SSH_PORT" -o BatchMode=yes -o StrictHostKeyChecking=accept-new -o ConnectTimeout=15)
    if [[ -n "${SSH_IDENTITY_FILE:-}" ]]; then
        out_ref+=(-i "$SSH_IDENTITY_FILE")
    fi
}

fetch_latest_s3() {
    local dest_dir="$1"
    local tier latest=""
    local base_uri
    base_uri="$(s3_base_uri)"

    for tier in daily weekly monthly; do
        if [[ "$S3_TOOL" == "aws" ]]; then
            local -a aws_opts=()
            s3_aws_opts aws_opts
            latest="$(
                aws s3 ls "${aws_opts[@]}" "${base_uri}/${tier}/" 2>/dev/null \
                    | awk '{print $NF}' \
                    | grep -E '^finflow_.*\.dump\.age$' \
                    | sort -r \
                    | head -n 1 || true
            )"
            if [[ -n "$latest" ]]; then
                aws s3 cp "${aws_opts[@]}" --only-show-errors \
                    "${base_uri}/${tier}/${latest}" "${dest_dir}/${latest}"
                aws s3 cp "${aws_opts[@]}" --only-show-errors \
                    "${base_uri}/${tier}/${latest}.sha256" "${dest_dir}/${latest}.sha256" 2>/dev/null || true
                printf '%s/%s' "$dest_dir" "$latest"
                return 0
            fi
        else
            latest="$(
                rclone lsf --files-only "${base_uri}/${tier}" 2>/dev/null \
                    | grep -E '^finflow_.*\.dump\.age$' \
                    | sort -r \
                    | head -n 1 || true
            )"
            if [[ -n "$latest" ]]; then
                rclone copyto "${base_uri}/${tier}/${latest}" "${dest_dir}/${latest}"
                rclone copyto "${base_uri}/${tier}/${latest}.sha256" "${dest_dir}/${latest}.sha256" 2>/dev/null || true
                printf '%s/%s' "$dest_dir" "$latest"
                return 0
            fi
        fi
    done

    die "No backup archive matching finflow_*.dump.age found under ${base_uri}"
}

fetch_latest_ssh() {
    local dest_dir="$1"
    local tier latest=""
    local -a ssh_opts=()
    build_ssh_opts ssh_opts

    for tier in daily weekly monthly; do
        local remote_tier_dir="${SSH_REMOTE_DIR}/${tier}"
        latest="$(
            ssh "${ssh_opts[@]}" "$SSH_TARGET" \
                "ls -1 -- '${remote_tier_dir}' 2>/dev/null || true" \
                | grep -E '^finflow_.*\.dump\.age$' \
                | sort -r \
                | head -n 1 || true
        )"
        if [[ -n "$latest" ]]; then
            if [[ "$SSH_TOOL" == "rsync" ]]; then
                local rsh_cmd="ssh -p ${SSH_PORT} -o BatchMode=yes -o StrictHostKeyChecking=accept-new -o ConnectTimeout=15"
                if [[ -n "${SSH_IDENTITY_FILE:-}" ]]; then
                    rsh_cmd="${rsh_cmd} -i ${SSH_IDENTITY_FILE}"
                fi
                rsync -az --protect-args -e "$rsh_cmd" \
                    "${SSH_TARGET}:${remote_tier_dir}/${latest}" "${dest_dir}/${latest}"
                rsync -az --protect-args -e "$rsh_cmd" \
                    "${SSH_TARGET}:${remote_tier_dir}/${latest}.sha256" "${dest_dir}/${latest}.sha256" 2>/dev/null || true
            else
                local -a scp_opts=(-P "$SSH_PORT" -o BatchMode=yes -o StrictHostKeyChecking=accept-new -o ConnectTimeout=15)
                if [[ -n "${SSH_IDENTITY_FILE:-}" ]]; then
                    scp_opts+=(-i "$SSH_IDENTITY_FILE")
                fi
                scp "${scp_opts[@]}" "${SSH_TARGET}:${remote_tier_dir}/${latest}" "${dest_dir}/${latest}"
                scp "${scp_opts[@]}" "${SSH_TARGET}:${remote_tier_dir}/${latest}.sha256" "${dest_dir}/${latest}.sha256" 2>/dev/null || true
            fi
            printf '%s/%s' "$dest_dir" "$latest"
            return 0
        fi
    done

    die "No backup archive matching finflow_*.dump.age found under ${SSH_TARGET}:${SSH_REMOTE_DIR}"
}

assert_min_count() {
    local table="$1"
    local actual="$2"
    local minimum="$3"
    [[ "$actual" =~ ^[0-9]+$ ]] || die "Invalid row count for finflow.${table}: '${actual}'"
    if [[ "$actual" -lt "$minimum" ]]; then
        die "Row count assertion failed for finflow.${table}: actual=${actual} < min=${minimum}"
    fi
}

main() {
    parse_args "$@"
    load_env_file
    validate_config

    if [[ "$DRY_RUN" -eq 1 ]]; then
        log "INFO" "DRY RUN OK: image=${RESTORE_PG_IMAGE}, source=${BACKUP_FILE_OVERRIDE:-${BACKUP_TARGET}}, db=${RESTORE_PG_DB}"
        exit 0
    fi

    WORK_DIR="$(mktemp -d -t finflow-restore-check.XXXXXX)"
    chmod 700 -- "$WORK_DIR"

    DRILL_STAGE="fetch_backup"
    local enc_file=""
    if [[ -n "$BACKUP_FILE_OVERRIDE" ]]; then
        enc_file="${WORK_DIR}/$(basename -- "$BACKUP_FILE_OVERRIDE")"
        cp -- "$BACKUP_FILE_OVERRIDE" "$enc_file"
        if [[ -f "${BACKUP_FILE_OVERRIDE}.sha256" ]]; then
            cp -- "${BACKUP_FILE_OVERRIDE}.sha256" "${enc_file}.sha256"
        fi
    elif [[ "$BACKUP_TARGET" == "s3" ]]; then
        enc_file="$(fetch_latest_s3 "$WORK_DIR")"
    else
        enc_file="$(fetch_latest_ssh "$WORK_DIR")"
    fi

    [[ -s "$enc_file" ]] || die "Downloaded backup archive is missing or zero bytes"
    log "INFO" "Using backup archive: $(basename -- "$enc_file")"

    if [[ -f "${enc_file}.sha256" ]]; then
        DRILL_STAGE="verify_checksum"
        (cd -- "$WORK_DIR" && sha256sum --check --status "$(basename -- "${enc_file}.sha256")") || \
            die "SHA-256 checksum verification failed for $(basename -- "$enc_file")"
        log "INFO" "SHA-256 checksum verified"
    fi

    DRILL_STAGE="decrypt"
    local decrypted_dump="${WORK_DIR}/restored.dump"
    age --decrypt --identity "$AGE_IDENTITY_FILE" --output "$decrypted_dump" "$enc_file"
    [[ -s "$decrypted_dump" ]] || die "Decrypted dump is missing or zero bytes"
    log "INFO" "Decrypted dump (bytes=$(stat -c '%s' -- "$decrypted_dump"))"

    DRILL_STAGE="start_ephemeral_db"
    TMP_CONTAINER="finflow-restore-check-${TIMESTAMP}-$$"
    local tmp_pg_password
    tmp_pg_password="$(od -An -N24 -tx1 /dev/urandom | tr -d ' \n')"

    docker run -d --rm \
        --name "$TMP_CONTAINER" \
        --network none \
        -e "POSTGRES_USER=${RESTORE_PG_USER}" \
        -e "POSTGRES_DB=${RESTORE_PG_DB}" \
        -e "POSTGRES_PASSWORD=${tmp_pg_password}" \
        "$RESTORE_PG_IMAGE" >/dev/null

    local elapsed=0
    until docker exec "$TMP_CONTAINER" pg_isready -U "$RESTORE_PG_USER" -d "$RESTORE_PG_DB" >/dev/null 2>&1; do
        sleep 1
        elapsed=$((elapsed + 1))
        if [[ "$elapsed" -ge "$RESTORE_WAIT_SECONDS" ]]; then
            die "Timed out waiting for ephemeral Postgres container after ${RESTORE_WAIT_SECONDS}s"
        fi
    done

    DRILL_STAGE="pg_restore"
    docker exec -i "$TMP_CONTAINER" \
        pg_restore --no-owner --no-acl --exit-on-error \
        -U "$RESTORE_PG_USER" -d "$RESTORE_PG_DB" \
        < "$decrypted_dump"
    log "INFO" "pg_restore completed successfully"

    # Drop plaintext dump immediately after restore succeeds.
    rm -f -- "$decrypted_dump"

    DRILL_STAGE="verify_schema_and_counts"
    local alembic_table alembic_version
    alembic_table="$(
        docker exec "$TMP_CONTAINER" psql -U "$RESTORE_PG_USER" -d "$RESTORE_PG_DB" -tAc \
            "SELECT to_regclass('finflow.alembic_version');"
    )"
    [[ "$alembic_table" == "finflow.alembic_version" ]] || \
        die "Missing finflow.alembic_version table after restore"

    alembic_version="$(
        docker exec "$TMP_CONTAINER" psql -U "$RESTORE_PG_USER" -d "$RESTORE_PG_DB" -tAc \
            "SELECT version_num FROM finflow.alembic_version LIMIT 1;"
    )"
    [[ -n "$alembic_version" ]] || die "finflow.alembic_version is empty after restore"

    local users_count accounts_count tx_count ledger_count
    users_count="$(docker exec "$TMP_CONTAINER" psql -U "$RESTORE_PG_USER" -d "$RESTORE_PG_DB" -tAc "SELECT count(*) FROM finflow.users;")"
    accounts_count="$(docker exec "$TMP_CONTAINER" psql -U "$RESTORE_PG_USER" -d "$RESTORE_PG_DB" -tAc "SELECT count(*) FROM finflow.accounts;")"
    tx_count="$(docker exec "$TMP_CONTAINER" psql -U "$RESTORE_PG_USER" -d "$RESTORE_PG_DB" -tAc "SELECT count(*) FROM finflow.transactions;")"
    ledger_count="$(docker exec "$TMP_CONTAINER" psql -U "$RESTORE_PG_USER" -d "$RESTORE_PG_DB" -tAc "SELECT count(*) FROM finflow.ledger_entries;")"

    assert_min_count "users" "$users_count" "$MIN_USERS"
    assert_min_count "accounts" "$accounts_count" "$MIN_ACCOUNTS"
    assert_min_count "transactions" "$tx_count" "$MIN_TRANSACTIONS"
    assert_min_count "ledger_entries" "$ledger_count" "$MIN_LEDGER_ENTRIES"

    DRILL_STAGE="done"
    ALERT_SENT=1
    local msg="FinFlow restore drill OK (file=$(basename -- "$enc_file"), alembic=${alembic_version}, users=${users_count}, accounts=${accounts_count}, transactions=${tx_count}, ledger_entries=${ledger_count})"
    log "INFO" "$msg"
    send_webhook_alert "ok" "$msg"
}

main "$@"
