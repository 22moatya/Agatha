# Hotel Booking API

[![CI](https://github.com/22moatya/hotel-booking-api/actions/workflows/ci.yml/badge.svg)](https://github.com/22moatya/hotel-booking-api/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
[![Node.js](https://img.shields.io/badge/node-%3E%3D20-339933?logo=node.js&logoColor=white)](https://nodejs.org)
[![Express](https://img.shields.io/badge/express-5-000000?logo=express&logoColor=white)](https://expressjs.com)
[![MongoDB](https://img.shields.io/badge/mongodb-mongoose-47A248?logo=mongodb&logoColor=white)](https://mongoosejs.com)

A production-minded REST API for a hotel website. Guests search rooms by date, book with a **card deposit paid online** (Kashier), and pay the remainder at the hotel. Staff and admins get a dashboard for arrivals, revenue and occupancy.

<!-- Add a screenshot of the Swagger UI here: ![Swagger UI](docs/images/swagger.png) -->

## Features

- **Authentication**: JWT with roles (`guest`, `staff`, `admin`), password reset by email, and password changes that invalidate older sessions
- **Rooms and amenities**: filtering, sorting and pagination, plus image upload to Cloudinary (up to 10 per room, with a cover image)
- **Availability and bookings**: date-overlap prevention, a temporary room hold while the deposit is pending, and automatic expiry of unpaid bookings
- **Online deposit with Kashier**: signed redirect and webhook, both verified and idempotent. The remainder is collected at the hotel
- **Cancellation policy**: the deposit is non-refundable, and a guest must explicitly confirm losing it. Hotel-initiated cancellations can be flagged for a manual refund
- **Reviews**: only after a completed stay, one per booking, with automatic rating averages
- **Transactional emails**: booking confirmation, cancellation, expiry and password reset
- **Admin dashboard**: overview, today's arrivals and departures, revenue, occupancy, and user management
- **API documentation**: OpenAPI 3 spec with Swagger UI

## Tech stack

Node.js, Express 5, MongoDB with Mongoose, JWT, bcrypt, Kashier (payments), Cloudinary (images), Nodemailer, Helmet, express-rate-limit, Multer, Swagger UI.

## Architecture

```text
src/
├── config/        # environment validation, database connection
├── controllers/   # request handlers
├── middlewares/   # auth, roles, rate limiting, sanitizing, uploads, errors
├── models/        # Mongoose schemas
├── routes/        # route definitions (and /api/docs)
├── services/      # Kashier, Cloudinary, payments, notifications
├── jobs/          # background jobs (expire unpaid bookings)
├── scripts/       # create-admin, seed
├── utils/         # helpers
├── app.js         # Express app
└── server.js      # entry point with graceful shutdown
docs/
├── openapi.yaml        # full API description
└── FRONTEND_GUIDE.md   # integration guide for the frontend
```

## Booking and payment flow

```mermaid
sequenceDiagram
    actor Guest
    participant FE as Frontend
    participant API as Hotel API
    participant K as Kashier

    Guest->>FE: Choose room and dates
    FE->>API: POST /bookings
    API-->>FE: Pending booking (room held)
    FE->>API: POST /payments/checkout
    API->>K: Create payment session
    K-->>API: sessionUrl
    API-->>FE: sessionUrl
    FE->>K: Redirect guest to pay the deposit
    K->>API: Signed redirect and webhook
    API->>API: Verify signature, confirm booking
    API-->>FE: Redirect to /payment-result
    Guest->>API: Pays the remainder at the hotel
```

## Getting started

**Requirements**: Node.js 20 or newer and a MongoDB database (local or Atlas).

```bash
git clone https://github.com/22moatya/hotel-booking-api.git
cd hotel-booking-api
npm install
cp .env.example .env        # on Windows: copy .env.example .env
```

Fill in `.env` (at least `MONGO_URI` and `JWT_SECRET`), then:

```bash
npm run seed                # optional: sample rooms and amenities
npm run create-admin -- "Admin Name" admin@example.com "StrongPassword"
npm run dev
```

The API is served at `http://localhost:3000/api/v1`, and the interactive docs at `http://localhost:3000/api/docs`.

> In development, leave `SMTP_HOST` empty and emails are printed in the terminal instead of being sent.

## Environment variables

See [`.env.example`](.env.example) for the full annotated list.

| Variable | Required | Description |
|---|---|---|
| `MONGO_URI` | yes | MongoDB connection string |
| `JWT_SECRET` | yes | At least 32 random characters (enforced in production) |
| `NODE_ENV` | no | `development` or `production` |
| `PORT` | no | Server port |
| `BACKEND_URL` | production | Public HTTPS URL of this API |
| `FRONTEND_URL` | production | Where guests land after payment and password reset |
| `CORS_ORIGINS` | no | Comma separated allowed browser origins |
| `TRUST_PROXY` | no | Number of reverse proxies in front of the server |
| `ENABLE_DOCS` | no | Serve Swagger UI at `/api/docs` |
| `DEPOSIT_PERCENT` | no | Deposit percentage of the booking total |
| `BOOKING_HOLD_MINUTES` | no | Minutes an unpaid booking holds the room |
| `KASHIER_*` | production | Merchant ID, Payment API key and secret key |
| `SMTP_*`, `EMAIL_FROM` | production | Email delivery |
| `CLOUDINARY_*` | for uploads | Image storage |
| `HOTEL_*` | no | Hotel name, phone and notification email |

## Scripts

| Command | Description |
|---|---|
| `npm run dev` | Start with nodemon |
| `npm start` | Start in production |
| `npm run check` | Verify that every module loads and the config is valid |
| `npm run lint` | Run ESLint |
| `npm run seed` | Insert sample data (development only) |
| `npm run create-admin` | Create or promote an admin user |

## API documentation

- **Swagger UI**: `/api/docs` (enabled in development, set `ENABLE_DOCS=true` elsewhere)
- **OpenAPI spec**: [`docs/openapi.yaml`](docs/openapi.yaml), also served at `/api/docs/openapi.json`
- **Frontend guide**: [`docs/FRONTEND_GUIDE.md`](docs/FRONTEND_GUIDE.md)

## Security

- Helmet headers and strict CORS (allow-list)
- Rate limiting on login, registration, password reset and checkout
- Input sanitizing against NoSQL operator injection, plus type checks on credentials
- Passwords hashed with bcrypt, and reset tokens stored only as SHA-256 hashes with a 15-minute expiry
- Kashier callbacks verified with HMAC signatures, amounts re-checked, and processing made idempotent
- Environment validation that refuses to start in production with weak or missing secrets
- Server-side price calculation: clients never send amounts

To report a vulnerability, see [SECURITY.md](SECURITY.md).

## Deployment notes

- Set `NODE_ENV=production`, a strong `JWT_SECRET`, an HTTPS `BACKEND_URL`, and `TRUST_PROXY=1` behind a platform proxy
- Build command: `npm install`. Start command: `npm start`
- Allow the server's address in MongoDB Atlas network access
- Use Kashier live keys and set `KASHIER_MODE=live` only after testing end to end in test mode

## Roadmap

- [ ] Automated tests (Jest and Supertest)
- [ ] Refresh tokens
- [ ] Redis-backed rate limiting for multi-instance deployments
- [ ] Arabic email templates
- [ ] Docker setup

## Contributing

Contributions are welcome. Please read [CONTRIBUTING.md](CONTRIBUTING.md) and the [Code of Conduct](CODE_OF_CONDUCT.md) first.

## License

Released under the [MIT License](LICENSE).

## Author

**Mostafa Attia**, Backend Node.js developer.
[GitHub](https://github.com/22moatya) · [LinkedIn](https://www.linkedin.com/in/mostafa-attia-bb1693254)
