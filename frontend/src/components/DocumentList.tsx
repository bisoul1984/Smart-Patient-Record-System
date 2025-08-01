import React from 'react';
import { Box, Typography, Paper } from '@mui/material';

export default function DocumentList() {
  return (
    <Box>
      <Typography variant="h4" gutterBottom>
        Documents
      </Typography>
      <Paper sx={{ p: 3 }}>
        <Typography variant="body1" color="text.secondary">
          Document management interface will be implemented here.
        </Typography>
      </Paper>
    </Box>
  );
}