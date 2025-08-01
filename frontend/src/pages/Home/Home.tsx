import React from 'react';
import {
  Box,
  Grid,
  Card,
  CardContent,
  Typography,
  Button,
  Avatar,
  Alert,
  AlertTitle,
} from '@mui/material';
import {
  Add as AddIcon,
  Search as SearchIcon,
  Upload as UploadIcon,
  QrCode as QrCodeIcon,
  Person as PersonIcon,
  Description as DocumentIcon,
  CheckCircle as CheckCircleIcon,
} from '@mui/icons-material';
import { useNavigate } from 'react-router-dom';

const Home: React.FC = () => {
  const navigate = useNavigate();

  const quickActions = [
    {
      icon: <AddIcon />,
      label: 'Register Patient',
      description: 'Add new patient to the system',
      action: () => navigate('/patients/new'),
      color: 'primary',
    },
    {
      icon: <SearchIcon />,
      label: 'Search Records',
      description: 'Find patient information quickly',
      action: () => navigate('/search'),
      color: 'secondary',
    },
    {
      icon: <UploadIcon />,
      label: 'Upload Document',
      description: 'Add medical documents',
      action: () => navigate('/documents/upload'),
      color: 'success',
    },
    {
      icon: <QrCodeIcon />,
      label: 'Scan QR Code',
      description: 'Quick patient identification',
      action: () => console.log('QR Scanner'),
      color: 'info',
    },
  ];

  return (
    <Box sx={{ flexGrow: 1, p: 3 }}>
      {/* Welcome Header */}
      <Box sx={{ mb: 4 }}>
        <Typography variant="h3" component="h1" gutterBottom>
          Welcome to Smart Patient Record System
        </Typography>
        <Typography variant="h6" color="text.secondary" gutterBottom>
          Ethiopian Public Hospitals - Digital Healthcare Management
        </Typography>
        <Alert severity="info" sx={{ mt: 2 }}>
          <AlertTitle>System Status</AlertTitle>
          All systems are operational. Last backup: 2 hours ago
        </Alert>
      </Box>

      {/* Quick Actions */}
      <Grid container spacing={3} sx={{ mb: 4 }}>
        <Grid item xs={12}>
          <Typography variant="h5" gutterBottom>
            Quick Actions
          </Typography>
        </Grid>
        {quickActions.map((action, index) => (
          <Grid item xs={12} sm={6} md={3} key={index}>
            <Card 
              sx={{ 
                height: '100%', 
                cursor: 'pointer',
                transition: 'transform 0.2s',
                '&:hover': {
                  transform: 'translateY(-4px)',
                  boxShadow: 4,
                }
              }}
              onClick={action.action}
            >
              <CardContent sx={{ textAlign: 'center', p: 3 }}>
                <Avatar 
                  sx={{ 
                    width: 56, 
                    height: 56, 
                    mx: 'auto', 
                    mb: 2,
                    bgcolor: `${action.color}.main`
                  }}
                >
                  {action.icon}
                </Avatar>
                <Typography variant="h6" gutterBottom>
                  {action.label}
                </Typography>
                <Typography variant="body2" color="text.secondary">
                  {action.description}
                </Typography>
              </CardContent>
            </Card>
          </Grid>
        ))}
      </Grid>

      {/* Statistics */}
      <Grid container spacing={3} sx={{ mb: 4 }}>
        <Grid item xs={12} md={8}>
          <Card>
            <CardContent>
              <Typography variant="h6" gutterBottom>
                System Statistics
              </Typography>
              <Grid container spacing={2}>
                <Grid item xs={6} sm={3}>
                  <Box sx={{ textAlign: 'center' }}>
                    <Typography variant="h4" color="primary">
                      1,247
                    </Typography>
                    <Typography variant="body2" color="text.secondary">
                      Total Patients
                    </Typography>
                  </Box>
                </Grid>
                <Grid item xs={6} sm={3}>
                  <Box sx={{ textAlign: 'center' }}>
                    <Typography variant="h4" color="secondary">
                      892
                    </Typography>
                    <Typography variant="body2" color="text.secondary">
                      Active Records
                    </Typography>
                  </Box>
                </Grid>
                <Grid item xs={6} sm={3}>
                  <Box sx={{ textAlign: 'center' }}>
                    <Typography variant="h4" color="success.main">
                      3,456
                    </Typography>
                    <Typography variant="body2" color="text.secondary">
                      Documents Processed
                    </Typography>
                  </Box>
                </Grid>
                <Grid item xs={6} sm={3}>
                  <Box sx={{ textAlign: 'center' }}>
                    <Typography variant="h4" color="info.main">
                      99.8%
                    </Typography>
                    <Typography variant="body2" color="text.secondary">
                      System Uptime
                    </Typography>
                  </Box>
                </Grid>
              </Grid>
            </CardContent>
          </Card>
        </Grid>

        {/* System Status */}
        <Grid item xs={12} md={4}>
          <Card>
            <CardContent>
              <Typography variant="h6" gutterBottom>
                System Status
              </Typography>
              <Box sx={{ display: 'flex', alignItems: 'center', mb: 2 }}>
                <Avatar sx={{ mr: 2, bgcolor: 'success.main' }}>
                  <CheckCircleIcon />
                </Avatar>
                <Box>
                  <Typography variant="body1">Database</Typography>
                  <Typography variant="body2" color="success.main">Online</Typography>
                </Box>
              </Box>
              <Box sx={{ display: 'flex', alignItems: 'center', mb: 2 }}>
                <Avatar sx={{ mr: 2, bgcolor: 'success.main' }}>
                  <CheckCircleIcon />
                </Avatar>
                <Box>
                  <Typography variant="body1">Storage</Typography>
                  <Typography variant="body2" color="success.main">Online</Typography>
                </Box>
              </Box>
              <Box sx={{ display: 'flex', alignItems: 'center', mb: 2 }}>
                <Avatar sx={{ mr: 2, bgcolor: 'success.main' }}>
                  <CheckCircleIcon />
                </Avatar>
                <Box>
                  <Typography variant="body1">API</Typography>
                  <Typography variant="body2" color="success.main">Online</Typography>
                </Box>
              </Box>
              <Box sx={{ display: 'flex', alignItems: 'center' }}>
                <Avatar sx={{ mr: 2, bgcolor: 'success.main' }}>
                  <CheckCircleIcon />
                </Avatar>
                <Box>
                  <Typography variant="body1">Security</Typography>
                  <Typography variant="body2" color="success.main">Online</Typography>
                </Box>
              </Box>
            </CardContent>
          </Card>
        </Grid>
      </Grid>

      {/* Quick Tools */}
      <Grid container spacing={3}>
        <Grid item xs={12} md={6}>
          <Card>
            <CardContent>
              <Typography variant="h6" gutterBottom>
                Recent Activities
              </Typography>
              <Box sx={{ mb: 2 }}>
                <Typography variant="body2" color="text.secondary">
                  New patient registered: Abebe Kebede
                </Typography>
                <Typography variant="caption" color="text.secondary">
                  2 minutes ago by Dr. Sarah Johnson
                </Typography>
              </Box>
              <Box sx={{ mb: 2 }}>
                <Typography variant="body2" color="text.secondary">
                  Medical report uploaded for Patient ID: P-2024-001
                </Typography>
                <Typography variant="caption" color="text.secondary">
                  5 minutes ago by Nurse Maria Garcia
                </Typography>
              </Box>
              <Box sx={{ mb: 2 }}>
                <Typography variant="body2" color="text.secondary">
                  Advanced search performed for diabetes patients
                </Typography>
                <Typography variant="caption" color="text.secondary">
                  10 minutes ago by Dr. Michael Chen
                </Typography>
              </Box>
            </CardContent>
          </Card>
        </Grid>

        <Grid item xs={12} md={6}>
          <Card>
            <CardContent>
              <Typography variant="h6" gutterBottom>
                Quick Tools
              </Typography>
              <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                <Button
                  variant="outlined"
                  startIcon={<PersonIcon />}
                  fullWidth
                  onClick={() => navigate('/patients')}
                >
                  View All Patients
                </Button>
                <Button
                  variant="outlined"
                  startIcon={<DocumentIcon />}
                  fullWidth
                  onClick={() => navigate('/documents')}
                >
                  Manage Documents
                </Button>
                <Button
                  variant="outlined"
                  startIcon={<SearchIcon />}
                  fullWidth
                  onClick={() => navigate('/search')}
                >
                  Advanced Search
                </Button>
                <Button
                  variant="outlined"
                  startIcon={<QrCodeIcon />}
                  fullWidth
                  onClick={() => console.log('QR Scanner')}
                >
                  QR Code Scanner
                </Button>
              </Box>
            </CardContent>
          </Card>
        </Grid>
      </Grid>
    </Box>
  );
};

export default Home; 