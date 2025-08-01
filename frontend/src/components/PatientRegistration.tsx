import React from 'react';
import { Box, Typography, Paper } from '@mui/material';

export default function PatientRegistration() {
  return (
    <Box>
      <Typography variant="h4" gutterBottom>
        Register New Patient
      </Typography>
      <Paper sx={{ p: 3 }}>
        <Typography variant="body1" color="text.secondary">
          Patient registration form will be implemented here.
        </Typography>
      </Paper>
    </Box>
  );
}