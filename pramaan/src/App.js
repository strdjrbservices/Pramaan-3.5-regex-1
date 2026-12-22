import React, { useState, useRef, useEffect, Suspense, lazy } from 'react';
import { Routes, Route, useLocation, useNavigate } from 'react-router-dom';
import 'bootstrap/dist/css/bootstrap.min.css';
import { ThemeContextProvider } from './context/ThemeContext';
import { IconButton, Box, CircularProgress } from '@mui/material';
import MenuIcon from '@mui/icons-material/Menu';
import DescriptionIcon from '@mui/icons-material/Description';
import CompareArrowsIcon from '@mui/icons-material/CompareArrows';
import SearchIcon from '@mui/icons-material/Search';
import AssignmentTurnedInIcon from '@mui/icons-material/AssignmentTurnedIn';
import HistoryIcon from '@mui/icons-material/History';
import AutoModeIcon from '@mui/icons-material/AutoMode';
// import AssignmentIcon from '@mui/icons-material/Assignment';

import Login from './components/auth/Login';
import Register from './components/auth/Register';
import ProtectedRoute from './components/ProtectedRoute';
import FloatingMenu from './components/Subject/layout/FloatingMenu';
import ErrorBoundary from './components/ErrorBoundary';
import NotFound from './components/NotFound';

const DJRBLogo = lazy(() => import('./components/auth/logo'));
const HomePage = lazy(() => import('./components/Subject/layout/HomePage'));
const Subject = lazy(() => import('./components/Subject/subject'));
const CustomQuery = lazy(() => import('./components/tools/CustomQuery'));
const Compare = lazy(() => import('./components/tools/Compare'));
const HtmlExtractor = lazy(() => import('./components/tools/HtmlExtractor'));
const Form1004D = lazy(() => import('./components/Subject/2.6/1004D'));
const History = lazy(() => import('./components/tools/History'));
const Guide = lazy(() => import('./components/pages/Guide'));
const ContactUs = lazy(() => import('./components/pages/ContactUs'));
const TermsOfService = lazy(() => import('./components/pages/TermsOfService'));
const PrivacyPolicy = lazy(() => import('./components/pages/PrivacyPolicy'));

function App() {
  const location = useLocation();
  const navigate = useNavigate();
  const menuButtonRef = useRef(null);

  const [isAuthenticated, setIsAuthenticated] = useState(
    localStorage.getItem('isAuthenticated') === 'true'
  );
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    localStorage.setItem('isAuthenticated', String(isAuthenticated));
  }, [isAuthenticated]);

  useEffect(() => {
    if ('scrollRestoration' in window.history) {
      window.history.scrollRestoration = 'manual';
    }
    window.scrollTo(0, 0);
    document.documentElement.scrollTop = 0;
    document.body.scrollTop = 0;
  }, [location.pathname]);
  const handleLogout = () => {
    setMenuOpen(false);
    setIsAuthenticated(false);
    localStorage.removeItem('isAuthenticated');
    localStorage.removeItem('username');
    localStorage.removeItem('authToken');
    navigate('/login', { replace: true });
  };

  const hideHeader = location.pathname === '/login';

  const navItems = [
    { label: 'Full Review', path: '/extractor', icon: <DescriptionIcon /> },
    { label: 'ECR Review', path: '/ecr', icon: <CompareArrowsIcon /> },
    { label: 'Revised Review', path: '/compare', icon: <CompareArrowsIcon /> },
    { label: 'Automation', path: 'https://strdjrb-pramaan-appraisal.hf.space/api/automation/', icon: <AutoModeIcon /> },
    { label: 'Custom Query', path: '/query', icon: <SearchIcon /> },
    { label: '1004D', path: '/1004D', icon: <AssignmentTurnedInIcon /> },
    // { label: 'Scenario', path: '/scenario2', icon: <AssignmentIcon /> },
    { label: 'History', path: '/history', icon: <HistoryIcon /> },

  ];

  return (
    <ErrorBoundary>
      {!hideHeader && (
        <IconButton
          ref={menuButtonRef}
          onClick={() => setMenuOpen((p) => !p)}
          sx={{
            position: 'fixed',
            top: 16,
            right: 24,
            zIndex: 1500,
            background: 'rgba(255,255,255,0.7)',
            backdropFilter: 'blur(10px)',
            boxShadow: '0 8px 30px rgba(0,0,0,0.12)',
            transition: 'all 0.35s ease',
            transform: menuOpen ? 'rotate(90deg) scale(1.05)' : 'rotate(0deg)',
            '&:hover': {
              background: 'rgba(255,255,255,0.9)',
              transform: 'rotate(90deg) scale(1.1)',
            },
          }}
        >
          <MenuIcon />
        </IconButton>
      )}

      {!hideHeader && (
        <FloatingMenu
          menuOpen={menuOpen}
          setMenuOpen={setMenuOpen}
          menuButtonRef={menuButtonRef}
          navItems={navItems}
          location={location}
          isAuthenticated={isAuthenticated}
          handleLogout={handleLogout}
        />
      )}

      <ThemeContextProvider>
        <Suspense
          fallback={
            <Box sx={{ display: 'flex', justifyContent: 'center', alignItems: 'center', minHeight: '60vh' }}>
              <CircularProgress />
            </Box>
          }
        >
          <Routes>

            <Route path="/register" element={<Register />} />
            <Route path="/login" element={<Login onLogin={() => setIsAuthenticated(true)} />} />
            <Route path="/contact" element={<ContactUs />} />

            <Route element={<ProtectedRoute isAuthenticated={isAuthenticated} />}>
              <Route path='/logo' element={<DJRBLogo />} />
              <Route path="/" element={<HomePage />} />
              <Route path="/extractor" element={<Subject />} />
              <Route path="/erc" element={<Subject defaultFormType="ERC" />} />
              <Route path="/ecr" element={<Subject defaultFormType="ERC" />} />
              <Route path="/query" element={<CustomQuery />} />
              <Route path="/compare" element={<Compare />} />
              <Route path="/html-extractor" element={<HtmlExtractor />} />
              <Route path="/1004D" element={<Form1004D />} />



              <Route path="/history" element={<History />} />
              <Route path="/guide" element={<Guide />} />
              <Route path="/terms" element={<TermsOfService />} />
              <Route path="/privacy" element={<PrivacyPolicy />} />
            </Route>
            <Route path="*" element={<NotFound />} />
          </Routes>
        </Suspense>
      </ThemeContextProvider>
    </ErrorBoundary>
  );
}

export default App;
