import React from 'react';
import { Box, Typography, Paper } from '@mui/material';

export default function DocumentUpload() {
  return (
    <Box>
      <Typography variant="h4" gutterBottom>
        Upload Document
      </Typography>
      <Paper sx={{ p: 3 }}>
        <Typography variant="body1" color="text.secondary">
          Document upload interface will be implemented here.
        </Typography>
      </Paper>
    </Box>
  );
}