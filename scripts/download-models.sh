#!/bin/bash

# Download all model folders from Google Drive using rclone
# Usage: ./scripts/download-models.sh

set -e

# Colors for output
GREEN='\033[0;32m'
BLUE='\033[0;34m'
RED='\033[0;31m'
NC='\033[0m' # No Color

echo -e "${BLUE}=== Google Drive Model Downloader ===${NC}\n"

# Check if rclone is installed
if ! command -v rclone &> /dev/null; then
    echo -e "${RED}Error: rclone is not installed${NC}"
    echo "Install it with: brew install rclone"
    echo "Then configure with: rclone config"
    exit 1
fi

# Check if gdrive remote is configured
if ! rclone listremotes | grep -q "gdrive:"; then
    echo -e "${RED}Error: 'gdrive' remote not configured${NC}"
    echo "Configure it with: rclone config"
    echo "Choose 'Google Drive' as the storage type and name it 'gdrive'"
    exit 1
fi

# Create output directory
OUTPUT_DIR="./downloaded-models"
mkdir -p "$OUTPUT_DIR"

echo -e "${GREEN}Output directory: $OUTPUT_DIR${NC}\n"

# Read CSV and extract folder IDs
CSV_FILE="Model Folders Tracking.csv"

if [ ! -f "$CSV_FILE" ]; then
    echo -e "${RED}Error: $CSV_FILE not found${NC}"
    exit 1
fi

# Extract folder IDs from URLs (skip header)
FOLDER_COUNT=0
tail -n +2 "$CSV_FILE" | while IFS=, read -r id url rest; do
    # Extract folder ID from Google Drive URL (macOS compatible)
    FOLDER_ID=$(echo "$url" | sed -n 's/.*folders\/\([^?]*\).*/\1/p')
    
    if [ -z "$FOLDER_ID" ]; then
        echo -e "${RED}Skipping invalid URL: $url${NC}"
        continue
    fi
    
    FOLDER_COUNT=$((FOLDER_COUNT + 1))
    DEST_DIR="$OUTPUT_DIR/folder-$id"
    
    echo -e "${BLUE}[$id/16] Downloading folder: $FOLDER_ID${NC}"
    echo -e "Destination: $DEST_DIR"
    
    # Download with rclone
    if rclone copy "gdrive:$FOLDER_ID" "$DEST_DIR" -P --drive-shared-with-me; then
        echo -e "${GREEN}✓ Successfully downloaded folder $id${NC}\n"
    else
        echo -e "${RED}✗ Failed to download folder $id${NC}\n"
    fi
done

echo -e "${GREEN}=== Download Complete ===${NC}"
echo -e "All models saved to: $OUTPUT_DIR"
