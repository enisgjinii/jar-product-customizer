# Download Google Drive Models

This directory contains scripts to automatically download all model folders from Google Drive using rclone.

## Prerequisites

### 1. Install rclone

```bash
brew install rclone
```

### 2. Configure Google Drive

Run the configuration wizard:

```bash
rclone config
```

Follow these steps:

1. Choose `n` for "New remote"
2. Name it: `gdrive`
3. Storage type: Enter number for "Google Drive" (usually 15)
4. Leave `client_id` empty (press Enter)
5. Leave `client_secret` empty (press Enter)
6. Choose scope: `1` (Full access)
7. Leave `root_folder_id` empty
8. Leave `service_account_file` empty
9. Edit advanced config: `N`
10. Use auto config: `Y` (this will open a browser)
11. Authorize rclone in the browser
12. Configure as team drive: `N`
13. Confirm and quit

## Download All Models

### Option 1: Node.js Script (Recommended)

```bash
# Run from project root
node scripts/download-models.js
```

or

```bash
./scripts/download-models.js
```

**Features:**

- Better progress display
- Real-time transfer stats
- Color-coded output
- Error handling

### Option 2: Bash Script

```bash
./scripts/download-models.sh
```

## What Happens

1. Reads `Model Folders Tracking.csv`
2. Extracts all Google Drive folder IDs
3. Downloads each folder to `./downloaded-models/folder-{id}/`
4. Shows progress for each download

## Output Structure

```
downloaded-models/
  ├── folder-1/
  ├── folder-2/
  ├── folder-3/
  ...
  └── folder-16/
```

## Manual Download (Single Folder)

To download a specific folder manually:

```bash
# Extract folder ID from URL
# Example: https://drive.google.com/drive/folders/1w8ajOgEEE3uP9Yw8vypmRbnu1TyII3zd
# Folder ID: 1w8ajOgEEE3uP9Yw8vypmRbnu1TyII3zd

rclone copy gdrive:1w8ajOgEEE3uP9Yw8vypmRbnu1TyII3zd ./my-folder -P
```

## Troubleshooting

### "rclone is not installed"

```bash
brew install rclone
```

### "'gdrive' remote not configured"

Run `rclone config` and set up the Google Drive remote as described above.

### "Rate limit exceeded"

Google Drive has rate limits. The script will retry automatically, but you can also:

- Wait a few minutes and run again
- Add `--tpslimit 10` flag to slow down transfers

### "Permission denied"

Make sure the Google Drive folders are shared with your Google account or are public.

## Advanced Usage

### Custom output directory

Edit the scripts and change `OUTPUT_DIR` variable.

### Exclude files

Add rclone filters:

```bash
rclone copy gdrive:FOLDER_ID ./dest --exclude "*.tmp" --exclude "*.bak"
```

### Resume interrupted download

The scripts use `rclone copy` which automatically skips already downloaded files. Just run the script again.

## Performance Tips

- Downloads run sequentially (one folder at a time)
- Each folder shows real-time progress
- Average download speed depends on your internet connection
- Large folders may take several minutes

## Clean Up

To remove all downloaded models:

```bash
rm -rf downloaded-models
```
