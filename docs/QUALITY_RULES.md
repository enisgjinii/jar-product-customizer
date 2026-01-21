# Project Quality Rules & Guidelines

To maintain a high-quality codebase, we follow these rules and best practices.

## 1. Code Style

- **Naming**: Use clear, descriptive variable and function names.
- **Components**: Keep components small and focused. Extract logic into hooks or utility functions where appropriate.
- **Formatting**: We use Prettier for code formatting. Run `npx prettier --write .` to format your code.

## 2. Linting

- Run `npm run lint` before committing code.
- Address all ESLint warnings and errors.
- Do not suppress lint rules unless absolutely necessary and documented.

## 3. Building

- Ensure `npm run build` succeeds locally before pushing.
- Fix all type errors (TypeScript) reported during the build.

## 4. Best Practices

- **Clean Code**: Remove unused imports, variables, and commented-out code.
- **Performance**: Optimize images using Next.js `Image` component. Use lazy loading for heavy components.
- **Accessibility**: Ensure all interactive elements have accessible labels (e.g., `aria-label`).
- **Commits**: Write clear, imperative commit messages (e.g., "Add user profile page" not "Added user profile page").

## 5. Maintenance

- Regularly update dependencies.
- Keep `package.json` clean and organized.
