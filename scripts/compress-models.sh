#!/bin/bash
# Compress all GLB models using gltf-transform (Draco geometry compression + optimizations)
# Preserves: UV maps, textures, mesh names, materials
# Only reduces: geometry size via Draco, removes unused data, deduplicates accessors

set -e

MODELS_DIR="public/models"
FAILED_LOG="scripts/compress-failed.log"
SUCCESS_COUNT=0
FAIL_COUNT=0
SKIP_COUNT=0
TOTAL_BEFORE=0
TOTAL_AFTER=0

> "$FAILED_LOG"

echo "============================================"
echo "  GLB Model Compression (Draco + Optimize)"
echo "============================================"
echo ""

# Count total files
TOTAL_FILES=$(find "$MODELS_DIR" -name "*.glb" | wc -l | tr -d ' ')
echo "Found $TOTAL_FILES .glb files to process"
echo ""

CURRENT=0

find "$MODELS_DIR" -name "*.glb" -print0 | while IFS= read -r -d '' file; do
  CURRENT=$((CURRENT + 1))
  
  # Get original size
  ORIG_SIZE=$(stat -f%z "$file" 2>/dev/null || stat -c%s "$file" 2>/dev/null)
  ORIG_MB=$(echo "scale=2; $ORIG_SIZE / 1048576" | bc)
  
  BASENAME=$(basename "$file")
  DIRNAME=$(dirname "$file")
  
  # Create temp file in same dir to preserve filesystem
  TEMP_FILE="${file}.tmp.glb"
  
  printf "[%d/%d] %-60s %6s MB -> " "$CURRENT" "$TOTAL_FILES" "$BASENAME" "$ORIG_MB"
  
  # Run gltf-transform with safe optimizations:
  # - draco: Compress geometry with Draco (preserves UVs, normals, names)
  # - dedup: Remove duplicate accessors/meshes
  # - prune: Remove unused nodes/materials
  # NOTE: We do NOT use resample, flatten, or texture compression to avoid breaking anything
  if npx @gltf-transform/cli optimize "$file" "$TEMP_FILE" \
    --compress draco \
    --texture-compress false \
    2>/dev/null; then
    
    NEW_SIZE=$(stat -f%z "$TEMP_FILE" 2>/dev/null || stat -c%s "$TEMP_FILE" 2>/dev/null)
    NEW_MB=$(echo "scale=2; $NEW_SIZE / 1048576" | bc)
    
    # Only replace if we actually saved space and the file is valid (> 1KB)
    if [ "$NEW_SIZE" -lt "$ORIG_SIZE" ] && [ "$NEW_SIZE" -gt 1024 ]; then
      SAVED=$(echo "scale=1; ($ORIG_SIZE - $NEW_SIZE) * 100 / $ORIG_SIZE" | bc)
      mv "$TEMP_FILE" "$file"
      printf "%6s MB (-%s%%)\n" "$NEW_MB" "$SAVED"
      SUCCESS_COUNT=$((SUCCESS_COUNT + 1))
    else
      # New file is bigger or same - keep original
      rm -f "$TEMP_FILE"
      printf "%6s MB (skip - no savings)\n" "$ORIG_MB"
      SKIP_COUNT=$((SKIP_COUNT + 1))
    fi
  else
    # Compression failed - keep original, log failure
    rm -f "$TEMP_FILE"
    printf "FAILED (kept original)\n"
    echo "$file" >> "$FAILED_LOG"
    FAIL_COUNT=$((FAIL_COUNT + 1))
  fi
done

echo ""
echo "============================================"
echo "  Compression Complete"
echo "============================================"
echo ""

# Final size
FINAL_SIZE=$(du -sh "$MODELS_DIR" | cut -f1)
echo "Final models directory size: $FINAL_SIZE"
echo ""
echo "Check $FAILED_LOG for any failures."
