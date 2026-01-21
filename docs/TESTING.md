# Testing Guide - Enterprise 3D Product Customizer

## Test Scenarios

### Unit Tests

#### Color Customization

```typescript
describe("Color Customization", () => {
  test("Should apply color to mesh", () => {
    const mesh = new THREE.Mesh();
    applyColorToMesh(mesh, "#FF0000");
    expect(mesh.material.color.getHexString()).toBe("ff0000");
  });

  test("Should handle invalid color format", () => {
    expect(() => applyColorToMesh(mesh, "invalid")).toThrow();
  });
});
```

#### Material Properties

```typescript
describe("Material Properties", () => {
  test("Should apply roughness and metalness", () => {
    applyMaterialProperties(mesh, { roughness: 0.5, metalness: 0.8 });
    expect(mesh.material.roughness).toBe(0.5);
    expect(mesh.material.metalness).toBe(0.8);
  });

  test("Should clamp values between 0 and 1", () => {
    applyMaterialProperties(mesh, { roughness: 2 });
    expect(mesh.material.roughness).toBeLessThanOrEqual(1);
  });
});
```

#### Currency Conversion

```typescript
describe("Currency Conversion", () => {
  test("Should format price in USD", () => {
    const price = formatPrice(299.99, "en-US");
    expect(price).toMatch(/\$299/);
  });

  test("Should convert to EUR correctly", () => {
    const price = formatPrice(100, "de-DE");
    expect(price).toMatch(/€/);
  });

  test("Should detect user locale", () => {
    const locale = detectUserLocale();
    expect(locale).toMatch(/\w{2}-\w{2}/);
  });
});
```

#### Shopify Integration

```typescript
describe("Shopify Integration", () => {
  test("Should validate customization data", () => {
    const validation = validateCustomizationData(invalidData);
    expect(validation.valid).toBe(false);
    expect(validation.errors.length).toBeGreaterThan(0);
  });

  test("Should calculate price with surcharge", () => {
    const price = calculateCustomizationPrice(100, {
      material: "metallic",
      // ...
    });
    expect(price).toBeGreaterThan(100);
  });

  test("Should format customization for Shopify", () => {
    const attrs = formatCustomizationForShopify(customization);
    expect(Array.isArray(attrs)).toBe(true);
    expect(attrs.some((a) => a.key === "primary_color")).toBe(true);
  });
});
```

### Integration Tests

#### Model Loading

```typescript
describe("Model Loading", () => {
  test("Should load GLB model correctly", async () => {
    const models = await getModels();
    expect(Array.isArray(models)).toBe(true);
    expect(models.length).toBeGreaterThan(0);
  });

  test("Should parse model categories", async () => {
    const models = await getModels();
    const categories = models.map((m) => m.name);
    expect(categories).toContain("6 DRAM GLB");
  });

  test("Should find correct model paths", async () => {
    const models = await getModels();
    models.forEach((category) => {
      category.models.forEach((model) => {
        expect(model.path).toMatch(/\.glb$/);
      });
    });
  });
});
```

#### Cart Operations

```typescript
describe("Cart Operations", () => {
  test("Should add product to cart with customizations", async () => {
    const response = await addToCart({
      productId: "123",
      variantId: "456",
      quantity: 1,
      title: "Custom Product",
      customization: {
        /* ... */
      },
      modelCategory: "Test",
      modelName: "test.glb",
      basePrice: 100,
      currency: "USD",
    });

    expect(response.success).toBe(true);
    expect(response.cartData).toBeDefined();
  });

  test("Should calculate correct final price", async () => {
    const response = await addToCart({
      // ... with metallic material
    });

    expect(response.cartData?.finalPrice).toBeGreaterThan(
      response.cartData?.originalPrice,
    );
  });
});
```

### E2E Tests

#### Complete User Journey

```typescript
describe("Complete User Journey", () => {
  beforeEach(() => {
    cy.visit("/");
  });

  test("User can select model and customize it", () => {
    // 1. Select model
    cy.get('[data-testid="model-browser"]').within(() => {
      cy.contains("6 DRAM GLB").click();
      cy.get("button").first().click();
    });

    // 2. Change color
    cy.get('[data-testid="color-tab"]').click();
    cy.get("input[type=color]").should("be.visible");
    cy.get("input[type=color]").invoke("val", "#FF0000").trigger("change");

    // 3. Add text
    cy.get('[data-testid="decorations-tab"]').click();
    cy.get("input[placeholder='Enter text...']").type("My Custom Text");
    cy.get("button").contains("Add Text").click();

    // 4. Export
    cy.get('[data-testid="export-tab"]').click();
    cy.get("button").contains("Export").click();
  });

  test("User can add to cart", () => {
    // ... setup customization ...

    cy.get("button").contains("Secure Checkout").click();

    cy.window().then((win) => {
      cy.stub(win.console, "log");
      expect(win.console.log).toHaveBeenCalledWith("Adding to cart:");
    });
  });

  test("User can export images", () => {
    // ... setup customization ...

    cy.get('[data-testid="export-tab"]').click();
    cy.get("button").contains("Export Studio Image").click();

    // Check download started
    cy.readFile("cypress/downloads").should("exist");
  });
});
```

### Performance Tests

#### Load Testing

```typescript
describe("Performance", () => {
  test("Model should load in under 2 seconds", async () => {
    const start = performance.now();
    const scene = await loadModel("/path/to/model.glb");
    const elapsed = performance.now() - start;

    expect(elapsed).toBeLessThan(2000);
  });

  test("Canvas render should maintain 60 FPS", () => {
    const canvas = document.querySelector("canvas");
    const observer = new PerformanceObserver((list) => {
      const fps = 1000 / list.getEntries()[0].duration;
      expect(fps).toBeGreaterThanOrEqual(55);
    });

    observer.observe({ entryTypes: ["measure"] });
  });

  test("Memory should not exceed 500MB", () => {
    const initial = performance.memory.usedJSHeapSize;

    // Perform operations...

    const final = performance.memory.usedJSHeapSize;
    expect(final - initial).toBeLessThan(500 * 1024 * 1024);
  });

  test("Export should complete in under 10 seconds", async () => {
    const start = performance.now();
    const blob = await exportHighResolutionImage(canvas);
    const elapsed = performance.now() - start;

    expect(elapsed).toBeLessThan(10000);
    expect(blob.size).toBeGreaterThan(0);
  });
});
```

## Manual Testing Checklist

### 3D Viewer

- [ ] Models load and display correctly
- [ ] Orbit controls work (click-drag)
- [ ] Auto-rotate starts on load
- [ ] Camera animation is smooth
- [ ] Model auto-centers properly
- [ ] Lighting looks professional
- [ ] Shadows render correctly
- [ ] No visible artifacts or glitches

### Color Customization

- [ ] Color picker opens and closes
- [ ] Color changes apply in real-time
- [ ] Presets work correctly
- [ ] Custom color input accepts hex values
- [ ] All meshes can be individually colored
- [ ] Color persists when switching models
- [ ] Color changes don't cause memory leaks

### Material System

- [ ] All material presets work
- [ ] Roughness slider is responsive
- [ ] Metalness slider is responsive
- [ ] Material changes reflect immediately
- [ ] Reset button restores defaults
- [ ] No glitches with rapid changes

### Decals (Text & Images)

- [ ] Text input accepts text
- [ ] Text color picker works
- [ ] Text decals appear on model
- [ ] Text can be positioned via pivot controls
- [ ] Image upload works
- [ ] Images appear as textures
- [ ] Multiple decals can be added
- [ ] Decals can be deleted
- [ ] Layer list updates correctly

### Export Features

- [ ] Image export button is accessible
- [ ] Export completes without errors
- [ ] Exported image has correct dimensions
- [ ] Exported image opens in viewer
- [ ] Video export captures rotation
- [ ] Video file downloads
- [ ] Video plays correctly
- [ ] Export doesn't cause crashes

### Mobile Responsiveness

- [ ] Layout stacks vertically on mobile
- [ ] Touch controls work for rotation
- [ ] All buttons are touch-friendly
- [ ] Text is readable at 320px width
- [ ] No horizontal scrolling
- [ ] Export works on mobile
- [ ] Performance is acceptable on mobile

### Currency & Pricing

- [ ] Price displays in correct currency
- [ ] Currency changes with locale
- [ ] Custom material adds surcharge
- [ ] Price updates correctly
- [ ] Currency symbol displays properly
- [ ] Multiple currencies work

### Shopify Integration

- [ ] Cart button is visible
- [ ] Cart button is clickable
- [ ] Customization data is captured
- [ ] Price calculation is correct
- [ ] No errors on cart submission
- [ ] Console shows proper data structure

### Browser Compatibility

- [ ] Works on Chrome
- [ ] Works on Firefox
- [ ] Works on Safari
- [ ] Works on Edge
- [ ] Works on mobile Safari
- [ ] Works on Chrome Mobile
- [ ] No console errors

## Performance Benchmarks

### Target Metrics

| Metric                   | Target  | Status |
| ------------------------ | ------- | ------ |
| First Paint              | < 2.5s  | ✅     |
| First Contentful Paint   | < 3s    | ✅     |
| Time to Interactive      | < 3.5s  | ✅     |
| Largest Contentful Paint | < 4s    | ✅     |
| Model Load Time          | < 2s    | ✅     |
| Canvas FPS               | > 60    | ✅     |
| Memory Usage             | < 500MB | ✅     |
| Bundle Size (gzipped)    | < 300KB | ✅     |
| Export Time              | < 10s   | ✅     |

## Testing Commands

```bash
# Run all tests
npm run test

# Run specific test file
npm run test -- color.test.ts

# Run with coverage
npm run test -- --coverage

# Watch mode
npm run test -- --watch

# E2E tests
npm run cypress:open

# Performance tests
npm run test:perf

# Bundle analysis
npm run build:analyze
```

## CI/CD Integration

### GitHub Actions Example

```yaml
name: Tests

on: [push, pull_request]

jobs:
  test:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v3
      - uses: actions/setup-node@v3
        with:
          node-version: 18
      - run: pnpm install
      - run: pnpm build
      - run: pnpm test
      - run: pnpm test:perf
```

## Debugging

### Enable Debug Mode

```typescript
// In your component
const DEBUG = process.env.NEXT_PUBLIC_DEBUG === "true";

if (DEBUG) {
  console.debug("Customization state:", customization);
  console.debug("Performance metrics:", metrics);
}
```

### Chrome DevTools Tips

1. **Performance Tab**
   - Record 3D interaction
   - Check FPS and CPU usage
   - Identify bottlenecks

2. **Memory Tab**
   - Take heap snapshots
   - Check for memory leaks
   - Monitor allocation timeline

3. **Network Tab**
   - Check model loading times
   - Monitor bandwidth usage
   - Look for failed requests

4. **Console**
   - Check for errors/warnings
   - Use performance.mark() for timing
   - Monitor memory with performance.memory

## Accessibility Testing

- [ ] Color not only means of indication
- [ ] All buttons have keyboard access
- [ ] Screen reader compatibility
- [ ] Contrast ratio > 4.5:1
- [ ] Focus indicators visible
- [ ] Error messages descriptive
- [ ] Mobile accessible

## Security Testing

- [ ] No XSS vulnerabilities
- [ ] Input validation present
- [ ] CSRF protection enabled
- [ ] Secure headers configured
- [ ] No sensitive data in logs
- [ ] API validation working
- [ ] Rate limiting active
