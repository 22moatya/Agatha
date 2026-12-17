# Contributing

Thanks for your interest in improving this project. Bug reports, ideas and pull requests are all welcome.

## Getting set up

1. Fork the repository and clone your fork.
2. Install dependencies: `npm install`.
3. Copy `.env.example` to `.env` and fill in at least `MONGO_URI` and `JWT_SECRET`.
4. Run `npm run seed` for sample data, then `npm run dev`.

Use Node.js 20 or newer (`.nvmrc` pins the recommended version).

## Before you open a pull request

Run both checks locally. CI runs the same ones.

```bash
npm run lint
npm run check
```

Then make sure that:

- the change does one thing and the pull request describes why
- new or changed endpoints are reflected in `docs/openapi.yaml`
- no secrets, `.env` files or personal data are included
- user input is validated and money amounts are never taken from the client

## Branches and commits

- Branch from `main` using a short name such as `feat/room-search` or `fix/booking-overlap`.
- Write commit messages in the [Conventional Commits](https://www.conventionalcommits.org) style:
  `feat: add room cover endpoint`, `fix: reject expired reset tokens`, `docs: update env table`.

## Code style

- Follow `.editorconfig` and the ESLint configuration.
- Keep controllers thin and put external calls (payments, images, email) in `src/services`.
- Reuse `ApiError` and `catchAsync` for error handling.

## Reporting bugs and requesting features

Open an issue using the templates. For bugs include the steps to reproduce, what you expected, and what happened. Never paste passwords, tokens or API keys.

For security problems, do not open a public issue. Follow [SECURITY.md](SECURITY.md).
