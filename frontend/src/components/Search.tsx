import React from 'react';
import { Box, Typography, Paper } from '@mui/material';

export default function Search() {
  return (
    <Box>
      <Typography variant="h4" gutterBottom>
        Search Records
      </Typography>
      <Paper sx={{ p: 3 }}>
        <Typography variant="body1" color="text.secondary">
          Advanced search interface will be implemented here.
        </Typography>
      </Paper>
    </Box>
  );
}