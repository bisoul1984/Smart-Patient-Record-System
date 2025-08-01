import React from 'react';
import { Box, Typography, Paper } from '@mui/material';

export default function PatientDetail() {
  return (
    <Box>
      <Typography variant="h4" gutterBottom>
        Patient Details
      </Typography>
      <Paper sx={{ p: 3 }}>
        <Typography variant="body1" color="text.secondary">
          Patient details view will be implemented here.
        </Typography>
      </Paper>
    </Box>
  );
}