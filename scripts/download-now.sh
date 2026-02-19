#!/bin/bash

echo "🔍 Testing Google Drive connection..."

# Test if gdrive remote works
if rclone lsd gdrive: --max-depth 1 > /dev/null 2>&1; then
    echo "✅ Google Drive connected!"
    echo ""
    echo "🚀 Starting download of all model folders..."
    echo ""
    node scripts/download-models.js
else
    echo "❌ Google Drive not connected."
    echo ""
    echo "Please run this command and follow the authorization:"
    echo "  rclone config"
    echo ""
    echo "Then choose:"
    echo "  n (New remote) → name: gdrive → storage: 24 (Google Drive)"
    echo "  → Press Enter for all defaults → scope: 1 → Auto config: Y"
fi
