#!/bin/bash
# Draco-compress and add 21 unique legacy models to public/models/
set -e

compress() {
  local src="$1"
  local dest="$2"
  mkdir -p "$(dirname "$dest")"
  if [ -f "$dest" ]; then
    echo "  SKIP (exists): $dest"
    return
  fi
  echo "  COMPRESS: $(basename "$src") -> $dest"
  gltf-transform draco "$src" "$dest" --quantize-position 14 --quantize-normal 10 --quantize-texcoord 12 2>/dev/null
  local orig=$(du -k "$src" | cut -f1)
  local comp=$(du -k "$dest" | cut -f1)
  echo "    ${orig}KB -> ${comp}KB ($(( (orig - comp) * 100 / orig ))% saved)"
}

echo "=== Adding 21 missing models to public/models/ ==="

# Aviator XL Container (13 models)
XL_DIR="public/models/Aviator xl container"

compress "public/Website 3D Models (1)/chubby gorilla glb/modeled glbs/aviator glbs/Aviator xl Container/10OZ (550CC) AVIATOR CR XL CONTAINER black with black.glb" \
  "$XL_DIR/10OZ (550CC) AVIATOR CR XL CONTAINER black with black.glb"

compress "public/Website 3D Models (1)/chubby gorilla glb/modeled glbs/aviator glbs/Aviator xl Container/10OZ (550CC) AVIATOR CR XL CONTAINER clear with black .glb" \
  "$XL_DIR/10OZ (550CC) AVIATOR CR XL CONTAINER clear with black .glb"

compress "public/Website 3D Models (1)/chubby gorilla glb/modeled glbs/aviator glbs/Aviator xl Container/10OZ (550CC) AVIATOR CR XL CONTAINER clear with white.glb" \
  "$XL_DIR/10OZ (550CC) AVIATOR CR XL CONTAINER clear with white.glb"

compress "public/Website 3D Models (1)/chubby gorilla glb/modeled glbs/aviator glbs/Aviator xl Container/10OZ (550CC) AVIATOR CR XL CONTAINER white with white.glb" \
  "$XL_DIR/10OZ (550CC) AVIATOR CR XL CONTAINER white with white.glb"

compress "public/Website 3D Models (1)/chubby gorilla glb/modeled glbs/aviator glbs/Aviator xl Container/18.5OZ (550CC) AVIATOR CR XL CONTAINER black with black.glb" \
  "$XL_DIR/18.5OZ (550CC) AVIATOR CR XL CONTAINER black with black.glb"

compress "public/Website 3D Models (1)/chubby gorilla glb/modeled glbs/aviator glbs/Aviator xl Container/18.5OZ (550CC) AVIATOR CR XL CONTAINER clear black with black.glb" \
  "$XL_DIR/18.5OZ (550CC) AVIATOR CR XL CONTAINER clear black with black.glb"

compress "public/Website 3D Models (2)/chubby gorilla glb/modeled glbs/aviator glbs/Aviator xl Container/18.5OZ (550CC) AVIATOR CR XL CONTAINER clear gold with black.glb" \
  "$XL_DIR/18.5OZ (550CC) AVIATOR CR XL CONTAINER clear gold with black.glb"

compress "public/Website 3D Models (1)/chubby gorilla glb/modeled glbs/aviator glbs/Aviator xl Container/18.5OZ (550CC) AVIATOR CR XL CONTAINER clear with black .glb" \
  "$XL_DIR/18.5OZ (550CC) AVIATOR CR XL CONTAINER clear with black .glb"

compress "public/Website 3D Models (1)/chubby gorilla glb/modeled glbs/aviator glbs/Aviator xl Container/18.5OZ (550CC) AVIATOR CR XL CONTAINER clear with white .glb" \
  "$XL_DIR/18.5OZ (550CC) AVIATOR CR XL CONTAINER clear with white .glb"

compress "public/Website 3D Models (1)/chubby gorilla glb/modeled glbs/aviator glbs/Aviator xl Container/18.5OZ (550CC) AVIATOR CR XL CONTAINER white with white .glb" \
  "$XL_DIR/18.5OZ (550CC) AVIATOR CR XL CONTAINER white with white .glb"

compress "public/Website 3D Models (2)/chubby gorilla glb/modeled glbs/aviator glbs/Aviator xl Container/21.5OZ (550CC) AVIATOR CR XL CONTAINER black with black.glb" \
  "$XL_DIR/21.5OZ (550CC) AVIATOR CR XL CONTAINER black with black.glb"

compress "public/Website 3D Models (2)/chubby gorilla glb/modeled glbs/aviator glbs/Aviator xl Container/21.5OZ (550CC) AVIATOR CR XL CONTAINER clear with black.glb" \
  "$XL_DIR/21.5OZ (550CC) AVIATOR CR XL CONTAINER clear with black.glb"

compress "public/Website 3D Models (2)/chubby gorilla glb/modeled glbs/aviator glbs/Aviator xl Container/21.5OZ (550CC) AVIATOR CR XL CONTAINER clear with white.glb" \
  "$XL_DIR/21.5OZ (550CC) AVIATOR CR XL CONTAINER clear with white.glb"

compress "public/Website 3D Models (2)/chubby gorilla glb/modeled glbs/aviator glbs/Aviator xl Container/21.5OZ (550CC) AVIATOR CR XL CONTAINER white with white.glb" \
  "$XL_DIR/21.5OZ (550CC) AVIATOR CR XL CONTAINER white with white.glb"

# 10OZ Spiral Container (1 model) -> goes to sprial container glb (existing category uses typo)
compress "public/Website 3D Models (1)/chubby gorilla glb/modeled glbs/sprial glbs/sprial container glb/10OZ (60CC) SPIRAL CR CONTAINER clear with white.glb" \
  "public/models/sprial container glb/10OZ (60CC) SPIRAL CR CONTAINER clear with white.glb" 2>/dev/null || \
compress "$(find 'public/Website 3D Models (1)' 'public/Website 3D Models (2)' -name '10OZ (60CC) SPIRAL CR CONTAINER*' -print -quit)" \
  "public/models/sprial container glb/10OZ (60CC) SPIRAL CR CONTAINER clear with white.glb"

# 8OZ Spiral Container -> sprial container glb
compress "$(find 'public/Website 3D Models (1)' 'public/Website 3D Models (2)' -name '8OZ (60CC) SPIRAL CR CONTAINER*' -print -quit)" \
  "public/models/sprial container glb/8OZ (60CC) SPIRAL CR CONTAINER clear with white.glb"

# Spiral Bottles (3 models)
SPIRAL_BTL="public/models/sprial bottles glb"

compress "public/Website 3D Models (1)/chubby gorilla glb/modeled glbs/sprial glbs/sprial bottles glb/16.5ML SPIRAL CR BOTTLE clear with white.glb" \
  "$SPIRAL_BTL/16.5ML SPIRAL CR BOTTLE clear with white.glb"

compress "public/Website 3D Models (1)/chubby gorilla glb/modeled glbs/sprial glbs/sprial bottles glb/16.5ML SPIRAL CR BOTTLE white with white.glb" \
  "$SPIRAL_BTL/16.5ML SPIRAL CR BOTTLE white with white.glb"

compress "public/Website 3D Models (1)/chubby gorilla glb/modeled glbs/sprial glbs/sprial bottles glb/20ML SPIRAL CR BOTTLE clear with black.glb" \
  "$SPIRAL_BTL/20ML SPIRAL CR BOTTLE clear with black.glb"

# Aviator Bottle (1 model)
compress "public/Website 3D Models (1)/chubby gorilla glb/modeled glbs/aviator glbs/Aviator Bottle glb/30ML AVIATOR CR BOTTLE CLEAR WITH BLACK .glb" \
  "public/models/Aviator Bottle glb/30ML AVIATOR CR BOTTLE CLEAR WITH BLACK .glb"

# Unicorn Bottle (1 model)
compress "public/Website 3D Models (2)/chubby gorilla glb/modeled glbs/unicorn glb/unicorn bottles glb/30ML PET UNICORN BOTTLE clear gold with black lid.glb" \
  "public/models/unicorn bottles glb/30ML PET UNICORN BOTTLE clear gold with black lid.glb"

# 60 DRAM GOLDEN (1 model)
compress "public/Website 3D Models (1)/GLB/DRAM/DRAM/60 DRAM GLB/60 DRAM GOLDEN.glb" \
  "public/models/60 DRAM GLB/60 DRAM GOLDEN.glb"

# Spiral Tube (1 model)
compress "public/Website 3D Models (1)/chubby gorilla glb/modeled glbs/sprial glbs/sprial tubes glb/95MM SPIRAL CR TUBE clear with white lid.glb" \
  "public/models/sprial tubes glb/95MM SPIRAL CR TUBE clear with white lid.glb"

echo ""
echo "=== Done! ==="
echo "New model count in public/models/:"
find public/models -name "*.glb" | wc -l
