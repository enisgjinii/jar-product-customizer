#!/bin/bash

# Automated rclone configuration for Google Drive
set -e

echo "🚀 Setting up rclone for Google Drive..."
echo ""
echo "⚠️  A browser window will open for you to authorize Google Drive access."
echo "Please sign in with your Google account when prompted."
echo ""
read -p "Press Enter to continue..."

# Run rclone config with automated inputs
# This will still require browser authorization
rclone config create gdrive drive \
  scope=drive \
  config_is_local=false

echo ""
echo "✅ Configuration complete!"
echo ""
echo "Testing connection..."

if rclone lsd gdrive: --max-depth 1 2>/dev/null; then
  echo "✅ Google Drive connected successfully!"
  echo ""
  echo "Ready to download models. Run:"
  echo "  node scripts/download-models.js"
else
  echo "⚠️  Could not verify connection. Please run manually:"
  echo "  rclone config"
fi
