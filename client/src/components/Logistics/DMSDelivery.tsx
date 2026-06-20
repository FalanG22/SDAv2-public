import React, { useState, useEffect } from 'react';
import { api, extractRows } from '../../services/api';
import { 
  Box, Typography, Card, CardContent, Button, 
  Stepper, Step, StepLabel, StepContent, Paper,
  IconButton, Divider, Avatar, Badge, Chip
} from '@mui/material';
import { useThemeColors } from '../../hooks/useThemeColors';
import { 
  CheckCircle as DoneIcon, 
  Room as PinIcon,
  Phone as PhoneIcon,
  CameraAlt as PhotoIcon,
  Draw as SignIcon,
  Navigation as NavIcon,
  Warning as AlertIcon,
  LocalShipping as TruckIcon,
  Inventory as BoxIcon
} from '@mui/icons-material';

// const API_BASE = ...

const DMSDelivery: React.FC = () => {
  const [activeStep, setActiveStep] = useState(0);
  const [route, setRoute] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  // Mock Route for Driver
  const mockRoute = {
    id: 1,
    vehicle: 'AF-123-JK',
    driver: 'Ricardo Arjona',
    stops: [
      { id: 101, customer: 'Juan Perez', address: 'Av. Callao 1234, CABA', items: 3, weight: '15kg', status: 'pending' },
      { id: 102, customer: 'Maria Lopez', address: 'Florida 500, CABA', items: 1, weight: '2kg', status: 'pending' },
      { id: 103, customer: 'Dist. Oeste', address: 'Av. Rivadavia 8000, CABA', items: 12, weight: '140kg', status: 'pending' },
    ]
  };

  useEffect(() => {
    // Simulate fetching assigned route
    setTimeout(() => {
      setRoute(mockRoute);
      setLoading(false);
    }, 1000);
  }, []);

  const handleNext = () => setActiveStep((prev) => prev + 1);
  const handleBack = () => setActiveStep((prev) => prev - 1);

  const openInMaps = (address: string) => {
    window.open(`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address)}`, '_blank');
  };

  const tc = useThemeColors();

  if (loading) return <Box sx={{ p: 4, textAlign: 'center', color: 'white' }}>Cargando Ruta...</Box>;

  return (
    <Box sx={{ p: 2, bgcolor: tc.bg, minHeight: '100vh', color: tc.text }}>
      {/* Header Mobile */}
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 2, mb: 3, p: 2, bgcolor: tc.accentGlow, borderRadius: '16px', border: '1px solid', borderColor: tc.border }}>
        <Avatar sx={{ bgcolor: tc.brandPrimary, color: 'white' }}><TruckIcon /></Avatar>
        <Box>
          <Typography variant="subtitle2" sx={{ fontWeight: 'bold' }}>Ruta de Hoy: {route.vehicle}</Typography>
          <Typography variant="caption" sx={{ color: tc.textSec }}>{route.stops.length} Entregas Pendientes</Typography>
        </Box>
        <Chip label="EN TRÁNSITO" size="small" sx={{ ml: 'auto', bgcolor: tc.brandPrimary, color: 'white', fontWeight: 'bold' }} />
      </Box>

      <Stepper activeStep={activeStep} orientation="vertical" sx={{ 
        '& .MuiStepIcon-root': { color: tc.border },
        '& .MuiStepIcon-root.Mui-active': { color: tc.brandPrimary },
        '& .MuiStepIcon-root.Mui-completed': { color: '#10b981' },
      }}>
        {route.stops.map((stop: any, index: number) => (
          <Step key={stop.id}>
            <StepLabel>
              <Typography sx={{ color: tc.text, fontWeight: activeStep === index ? 'bold' : 'normal' }}>
                {stop.customer}
              </Typography>
              <Typography variant="caption" sx={{ color: tc.textSec }}>
                {stop.address}
              </Typography>
            </StepLabel>
            <StepContent>
              <Card sx={{ bgcolor: tc.surface, border: '1px solid', borderColor: tc.border, color: tc.text, borderRadius: '16px', mt: 1 }}>
                <CardContent>
                  <Box sx={{ display: 'flex', justifyContent: 'space-between', mb: 2 }}>
                    <Typography variant="body2" sx={{ color: tc.textSec }}><BoxIcon sx={{ fontSize: 16, mr: 1, verticalAlign: 'middle' }} /> {stop.items} Bultos</Typography>
                    <Typography variant="body2" sx={{ fontWeight: 'bold' }}>{stop.weight}</Typography>
                  </Box>
                  
                  <Box sx={{ display: 'flex', gap: 1, mb: 2 }}>
                    <Button 
                      fullWidth 
                      variant="outlined" 
                      startIcon={<NavIcon />}
                      onClick={() => openInMaps(stop.address)}
                      sx={{ borderRadius: '10px', color: tc.brandPrimary, borderColor: tc.brandPrimary }}
                    >
                      Navegar
                    </Button>
                    <IconButton sx={{ bgcolor: tc.accentGlow, color: tc.brandPrimary }}><PhoneIcon /></IconButton>
                  </Box>

                  <Divider sx={{ my: 2, borderColor: tc.border }} />

                  <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
                    <Button 
                      fullWidth 
                      variant="contained" 
                      startIcon={<DoneIcon />}
                      onClick={handleNext}
                      sx={{ borderRadius: '10px', bgcolor: '#10b981', '&:hover': { bgcolor: '#059669' } }}
                    >
                      Confirmar Entrega
                    </Button>
                    <Button 
                      fullWidth 
                      variant="text" 
                      startIcon={<AlertIcon />}
                      sx={{ color: '#ef4444' }}
                    >
                      Reportar Incidencia
                    </Button>
                  </Box>
                </CardContent>
              </Card>
            </StepContent>
          </Step>
        ))}
      </Stepper>

      {activeStep === route.stops.length && (
        <Paper square elevation={0} sx={{ p: 3, bgcolor: 'transparent', textAlign: 'center' }}>
          <DoneIcon sx={{ fontSize: 60, color: '#10b981', mb: 2 }} />
          <Typography variant="h5" sx={{ color: tc.text, mb: 1 }}>¡Ruta Completada!</Typography>
          <Typography variant="body2" sx={{ color: tc.textSec, mb: 3 }}>
            Todas las entregas han sido confirmadas y sincronizadas.
          </Typography>
          <Button variant="contained" onClick={() => setActiveStep(0)} sx={{ borderRadius: '10px', bgcolor: tc.brandPrimary }}>
            Volver al Inicio
          </Button>
        </Paper>
      )}
    </Box>
  );
};

export default DMSDelivery;
