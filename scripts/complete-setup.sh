#!/bin/bash

# Complete automation script for downloading Google Drive models
set -e

echo "╔════════════════════════════════════════════════════════════╗"
echo "║  Google Drive Model Downloader - Complete Setup & Download ║"
echo "╚════════════════════════════════════════════════════════════╝"
echo ""

# Check if rclone is installed
if ! command -v rclone &> /dev/null; then
    echo "❌ rclone not found"
    echo "✅ rclone is already installed!"
else
    echo "✅ rclone is installed"
fi

echo ""
echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
echo "Step 1: Configure Google Drive Access"
echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
echo ""

# Check if gdrive remote exists
if rclone listremotes 2>/dev/null | grep -q "gdrive:"; then
    echo "✅ Google Drive remote 'gdrive' is already configured"
    echo ""
    read -p "Do you want to reconfigure it? (y/N): " reconfigure
    if [[ $reconfigure =~ ^[Yy]$ ]]; then
        rclone config delete gdrive
        echo "📝 Opening configuration wizard..."
        echo ""
        echo "In the wizard:"
        echo "  1. Choose 'n' for New remote"
        echo "  2. Name: gdrive"
        echo "  3. Storage: Select Google Drive (usually option 15)"
        echo "  4. Press Enter for all empty fields"
        echo "  5. Scope: Choose 1 (Full access)"
        echo "  6. Auto config: Y (will open browser)"
        echo "  7. Sign in with your Google account"
        echo ""
        read -p "Press Enter to start configuration..."
        rclone config
    fi
else
    echo "📝 Google Drive not configured. Opening interactive setup..."
    echo ""
    echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
    echo "CONFIGURATION WIZARD - Follow these steps:"
    echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
    echo ""
    echo "  1️⃣  Choose: n (New remote)"
    echo "  2️⃣  Name: gdrive"
    echo "  3️⃣  Storage: 15 (Google Drive)"
    echo "  4️⃣  client_id: [just press Enter]"
    echo "  5️⃣  client_secret: [just press Enter]"
    echo "  6️⃣  scope: 1 (Full access)"
    echo "  7️⃣  root_folder_id: [just press Enter]"
    echo "  8️⃣  service_account_file: [just press Enter]"
    echo "  9️⃣  Edit advanced: N"
    echo "  🔟 Auto config: Y (browser will open)"
    echo "  1️⃣1️⃣ Team Drive: N"
    echo "  1️⃣2️⃣ Keep this: Y"
    echo "  1️⃣3️⃣ Quit: q"
    echo ""
    read -p "Press Enter to start the wizard..."
    echo ""
    
    rclone config
fi

echo ""
echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
echo "Step 2: Testing Connection"
echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
echo ""

if rclone lsd gdrive: --max-depth 1 2>/dev/null | head -5; then
    echo ""
    echo "✅ Google Drive connected successfully!"
else
    echo "❌ Connection test failed"
    echo "Please run: rclone config"
    exit 1
fi

echo ""
echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
echo "Step 3: Downloading All Models"
echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
echo ""

read -p "Start downloading all 16 model folders? (Y/n): " start_download
if [[ ! $start_download =~ ^[Nn]$ ]]; then
    echo ""
    echo "🚀 Starting download..."
    echo ""
    node scripts/download-models.js
else
    echo ""
    echo "Skipped download. Run later with:"
    echo "  node scripts/download-models.js"
fi

echo ""
echo "╔════════════════════════════════════════════════════════════╗"
echo "║                    ✅ Setup Complete!                       ║"
echo "╚════════════════════════════════════════════════════════════╝"
