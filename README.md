# BizFlow ERP

**A Modern Enterprise Resource Planning (ERP) System**

BizFlow ERP is a modern, full-stack Enterprise Resource Planning application designed to simplify and streamline business operations. It provides a centralized platform for managing customers, sales, inventory, and other essential business activities through an intuitive and responsive interface.

Built with modern web technologies, BizFlow ERP focuses on performance, scalability, data consistency, and practical business workflows.

## 🚀 Key Features

- **Authentication & Authorization** – Secure user authentication and role-based access control.
- **Company Management** – Company selection and multi-company workspace support.
- **Dashboard** – Centralized application interface for business operations.
- **Customer Management** – Create, view, update, and manage customer information.
- **Sales Management** – Manage sales transactions and order workflows.
- **Point of Sale (POS)** – Support for streamlined sales operations.
- **Inventory Management** – Product stock tracking and inventory reconciliation.
- **Responsive Design** – Optimized layouts for desktop, tablet, and mobile devices.

## 🛠️ Technology Stack

### Frontend
- React.js
- JavaScript
- Modern CSS
- Responsive UI Components

### Backend
- Node.js
- Express.js
- RESTful API Architecture
- JWT-based Authentication

### Database
- PostgreSQL
- Native SQL Queries
- Parameterized Queries
- Database Migrations

### Development Tools
- Git & GitHub
- Visual Studio Code
- pgAdmin 4
- npm

## 🏗️ Architecture

BizFlow ERP follows a client-server architecture:

```text
BizFlow ERP
│
├── Frontend
│   └── React.js
│       ├── Authentication
│       ├── Dashboard
│       ├── Customers
│       ├── Sales
│       └── POS
│
├── Backend
│   └── Node.js + Express.js
│       ├── REST APIs
│       ├── Authentication
│       ├── Business Logic
│       └── Database Operations
│
└── Database
    └── PostgreSQL
        ├── Users
        ├── Companies
        ├── Customers
        ├── Products
        ├── Sales
        └── Inventory
```

## 💻 Getting Started

### Prerequisites

Make sure you have installed:

- Node.js
- npm
- PostgreSQL
- Git

### 1. Clone the Repository

```bash
git clone YOUR_REPOSITORY_URL
```

```bash
cd bizflow-erp
```

### 2. Install Dependencies

Install the frontend and backend dependencies according to their respective package configurations.

```bash
npm install
```

### 3. Configure Environment Variables

Create the required `.env` file in the backend directory.

Example configuration:

```env
PORT=5000
NODE_ENV=development
CLIENT_URL=http://localhost:5173
DB_HOST=127.0.0.1
DB_PORT=5432
DB_NAME=bizflow_erp
DB_USER=postgres
DB_PASSWORD=your_local_postgres_password
DB_SSL=false
JWT_SECRET=your_secure_secret
```

In development, BizFlow ignores `DATABASE_URL` and only accepts a loopback `DB_HOST`. This prevents a local server from connecting to Neon even if a production URL remains in `server/.env`. Never commit real credentials.

### 4. Configure PostgreSQL

For a fresh, isolated local setup, create `bizflow_erp` on local PostgreSQL:

```powershell
createdb --host=127.0.0.1 --port=5432 --username=postgres bizflow_erp
```

Before applying migrations or seed data, verify the connection target:

```powershell
psql --host=127.0.0.1 --port=5432 --username=postgres --dbname=bizflow_erp -c "SELECT current_database(), inet_server_addr(), inet_server_port();"
```

Proceed only when the result is `bizflow_erp` on a loopback address. Then, from the project root, initialize a fresh local database:

```powershell
npm run db:migrate
npm run db:seed
```

Do not rerun the seed against a local database containing data you need to preserve; it upserts the public demo account and membership. Never run these commands with `NODE_ENV=production`.

### 5. Run the Application

Start the backend and frontend using the development scripts defined in their respective `package.json` files.

Default development addresses:

| Service | URL |
|---|---|
| Frontend | http://localhost:5173 |
| Backend | http://localhost:5000 |

## 🔐 Security & Development Practices

- Parameterized SQL queries to help prevent SQL injection.
- Role-based access control.
- Secure authentication workflows.
- Environment-based configuration.
- Structured database migrations.
- Data consistency and validation.
- Git-based version control.

## 📱 Responsive Design

BizFlow ERP is designed to provide a consistent user experience across different screen sizes, including desktop, tablet, and mobile devices.

## 🎯 Project Goals

The primary goal of BizFlow ERP is to demonstrate practical full-stack development skills through a real-world business management application.

The project emphasizes:

- Scalable backend architecture.
- Relational database design.
- REST API development.
- Modern React application development.
- Secure authentication and authorization.
- Business workflow implementation.
- Maintainable and organized code.

## 🔮 Future Improvements

- Advanced reporting and analytics.
- Purchase and supplier management.
- Advanced inventory operations.
- Financial and accounting management.
- Employee management.
- Automated business reports.
- Enhanced dashboard insights.

## 👨‍💻 Developer

**Anil Chandra Robidas**

Full-Stack Developer | React.js | Node.js | PostgreSQL | PHP | WordPress

## 📄 License

This project is developed for portfolio and demonstration purposes. Please contact the author for permission before redistributing or using the project commercially.
