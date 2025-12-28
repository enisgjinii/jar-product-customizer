# Contributing to Enterprise 3D Customizer

First off, thanks for taking the time to contribute! 🎉

The following is a set of guidelines for contributing to this project. These are mostly guidelines, not rules. Use your best judgment, and feel free to propose changes to this document in a pull request.

## 💻 Development Workflow

1. **Fork the repository** and clone it locally.
2. Install dependencies: `pnpm install`.
3. Create a branch for your feature/fix: `git checkout -b feature/my-cool-feature`.
4. Make your changes.
5. **Run Linting**: Ensure code quality by running `npm run lint`.
6. **Verify Build**: Always run `npm run build` before pushing to ensure no build errors.

## 🎨 Coding Standards

- **TypeScript**: We use strict TypeScript. Avoid `any` where possible (though sometimes necessary for complex 3D ref types).
- **Tailwind CSS**: Use utility classes for styling. Avoid custom CSS unless absolutely necessary for complex animations.
- **Components**:
  - Use `shadcn/ui` primitives for base UI elements.
  - Keep components small and focused.
  - Place reusable components in `components/ui`.
- **3D / R3F**:
  - Performance is key. Use `instancedMesh` for repeated geometry if possible.
  - Keep the 3D scene (Canvas) optimized. Avoid heavy computations in `useFrame` if not needed.

## 📝 Commit Messages

We follow the [Conventional Commits](https://www.conventionalcommits.org/) specification:

- `feat: add new texture editor`
- `fix: resolve currency hydration error`
- `docs: update readme with setup instructions`
- `style: refine button padding`
- `refactor: simplify customization state logic`

## 🐛 Reporting Bugs

Bugs are tracked as GitHub issues. When filing an issue, explain the problem and include additional details to help maintainers reproduce the problem:

- Use a clear and descriptive title for the issue to identify the problem.
- Describe the exact steps which reproduce the problem in as many details as possible.
- Provide specific examples to demonstrate the steps.

## 🚀 Pull Requests

1. Fill in the required template.
2. Do not include issue numbers in the PR title.
3. Include screenshots and animated GIFs in your pull request whenever possible.
4. Follow the code style of the project.

Thank you for your contributions!
