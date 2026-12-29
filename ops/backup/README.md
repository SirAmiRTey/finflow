# FinFlow Off-Site Encrypted Backups (`ops/backup/`)

Production-ready, secret-free PostgreSQL backup and monthly restore-drill toolkit for FinFlow (`INF-11` + `INF-12`).

## Files

- `finflow-backup.sh` — Daily `pg_dump --format=custom` backup, TOC verification via `pg_restore --list`, `age` public-key encryption, upload to S3-compatible storage (`aws` / `rclone`) or a secondary SSH host (`rsync` / `scp`), `7 daily / 4 weekly / 3 monthly` retention pruning, and optional webhook alerts.
- `finflow-restore-check.sh` — Monthly restore drill that decrypts the latest backup (or `--backup-file`) into an isolated ephemeral `postgres:16-alpine` container (`--network none`), runs `pg_restore --exit-on-error`, asserts `finflow.alembic_version` and row counts (`users`, `accounts`, `transactions`, `ledger_entries`), and cleans up unconditionally via `trap`.
- `finflow-backup.env.example` — Placeholder configuration template. Copy outside the repo and lock permissions to `600`.

## Prerequisites

- **Backup host:** `bash`, `docker`, `age`, `sha256sum`, `curl` (optional for alerts), and either:
  - `aws` CLI or `rclone` (when `BACKUP_TARGET=s3`), or
  - `ssh` + `rsync`/`scp` (when `BACKUP_TARGET=ssh`).
- **Restore-drill host:** same tools plus access to the `age` private key (`AGE_IDENTITY_FILE`) and `postgres:16-alpine` image.

## Quick Setup

1. **Generate an `age` keypair on a trusted/offline machine** (keep the private key off the primary VPS):
   ```bash
   age-keygen -o finflow-backup.key
   chmod 600 finflow-backup.key
   # Copy only the public key line (age1...) to the VPS config.
   ```

2. **Install the env file with strict permissions:**
   ```bash
   sudo mkdir -p /etc/finflow
   sudo cp ops/backup/finflow-backup.env.example /etc/finflow/backup.env
   sudo chmod 600 /etc/finflow/backup.env
   sudoedit /etc/finflow/backup.env
   ```

3. **Dry-run verify configuration:**
   ```bash
   ./ops/backup/finflow-backup.sh --env-file /etc/finflow/backup.env --dry-run
   ```

4. **Run an immediate backup and verify a restore drill:**
   ```bash
   ./ops/backup/finflow-backup.sh --env-file /etc/finflow/backup.env
   ./ops/backup/finflow-restore-check.sh --env-file /etc/finflow/restore.env
   ```

## `systemd` Automation Examples

### Daily Backup Service & Timer

`/etc/systemd/system/finflow-backup.service`:
```ini
[Unit]
Description=FinFlow encrypted off-site PostgreSQL backup
After=docker.service network-online.target
Wants=network-online.target

[Service]
Type=oneshot
ExecStart=/path/to/finflow/ops/backup/finflow-backup.sh --env-file /etc/finflow/backup.env
NoNewPrivileges=true
PrivateTmp=true
ProtectSystem=strict
ReadWritePaths=/tmp
```

`/etc/systemd/system/finflow-backup.timer`:
```ini
[Unit]
Description=Run FinFlow backup daily at 03:15 UTC

[Timer]
OnCalendar=*-*-* 03:15:00 UTC
Persistent=true
RandomizedDelaySec=120

[Install]
WantedBy=timers.target
```

### Monthly Restore Drill Service & Timer

`/etc/systemd/system/finflow-restore-check.service`:
```ini
[Unit]
Description=FinFlow monthly encrypted backup restore drill
After=docker.service network-online.target
Wants=network-online.target

[Service]
Type=oneshot
ExecStart=/path/to/finflow/ops/backup/finflow-restore-check.sh --env-file /etc/finflow/restore.env
NoNewPrivileges=true
PrivateTmp=true
```

`/etc/systemd/system/finflow-restore-check.timer`:
```ini
[Unit]
Description=Run FinFlow restore drill on the 1st of each month

[Timer]
OnCalendar=*-*-01 04:30:00 UTC
Persistent=true

[Install]
WantedBy=timers.target
```

Enable timers:
```bash
sudo systemctl daemon-reload
sudo systemctl enable --now finflow-backup.timer finflow-restore-check.timer
sudo systemctl list-timers 'finflow-*'
```

## Security Notes

- Only `age` public keys (`AGE_RECIPIENT` / `AGE_RECIPIENTS_FILE`) belong on the production host; symmetric passphrases are not used.
- Plaintext dumps live only inside a `mktemp -d` directory (`chmod 700`) and are deleted immediately after encryption/restore and again on `EXIT`.
- Both scripts verify file permissions (`600` or `400`) on env and key files before sourcing or decrypting.
- Never commit `.env` files, private keys, webhook URLs, or hostnames to this repository.
