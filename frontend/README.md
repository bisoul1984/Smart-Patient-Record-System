# SPRS Frontend

This is the frontend application for the Smart Patient Record System (SPRS).

## Local Development

### Prerequisites

- Node.js (version 16 or higher)
- npm (comes with Node.js)

### Installation

1. Navigate to the frontend directory:
   ```bash
   cd frontend
   ```

2. Install dependencies:
   ```bash
   npm install
   ```

3. Start the development server:
   ```bash
   npm start
   ```

4. Open your browser and navigate to `http://localhost:3000`

### Features

- **Dashboard**: Overview of system statistics and quick actions
- **Patient Management**: View, register, and manage patient records
- **Document Management**: Upload and manage patient documents
- **Search**: Advanced search functionality for patient records
- **Settings**: System configuration and user preferences

### Authentication

For local development, the app uses a mock authentication system. You can log in with any email and password combination.

### Available Scripts

- `npm start`: Starts the development server
- `npm build`: Builds the app for production
- `npm test`: Runs the test suite
- `npm eject`: Ejects from Create React App (not recommended)

### Project Structure

```
src/
├── components/          # React components
│   ├── Layout.tsx      # Main layout with navigation
│   ├── Login.tsx       # Login page
│   ├── Dashboard.tsx   # Dashboard overview
│   ├── PatientList.tsx # Patient list view
│   └── ...            # Other components
├── hooks/              # Custom React hooks
│   └── useAuth.tsx     # Authentication hook
├── App.tsx             # Main app component
└── index.tsx           # App entry point
```

### Technologies Used

- React 18
- TypeScript
- Material-UI (MUI)
- React Router
- React Query
- React Toastify

### Development Notes

- The app is currently using mock data for demonstration purposes
- In production, it will connect to AWS services (DynamoDB, S3, Lambda, etc.)
- The authentication system will be replaced with AWS Cognito
- All API calls will be routed through AWS API Gateway

### Troubleshooting

If you encounter any issues:

1. Make sure all dependencies are installed: `npm install`
2. Clear npm cache: `npm cache clean --force`
3. Delete node_modules and reinstall: `rm -rf node_modules && npm install`
4. Check that you're using a compatible Node.js version

### Next Steps

1. Implement real API integration with AWS services
2. Add comprehensive form validation
3. Implement file upload functionality
4. Add advanced search features
5. Implement real-time notifications
6. Add offline support with service workers