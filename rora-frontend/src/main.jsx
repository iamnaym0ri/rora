import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { Toaster } from 'react-hot-toast';
import {BrowserRouter, Routes, Route} from 'react-router-dom';
import './index.css'
import App from './App.jsx'
import Protect from './pages/Components/protect.jsx';
import AuthProvider from './Auth.jsx';
import Login from './pages/Login.jsx';
import Register from './pages/Register.jsx';
import RegisterComplete from './pages/RegisterComplete.jsx';
import Settings from './pages/Settings.jsx';
import VerseSettings from './pages/VerseSettings.jsx';
import ViewProfile from './pages/Profile.jsx';
import VerseNav from './verseNav.jsx';
import SpotifyConnectorCallback from './pages/SpotifyConnectorCallback.jsx';

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <BrowserRouter>
       <AuthProvider>
          <Toaster />
          <Routes>
            <Route path='/' element={<Login />} />
            <Route path='/login' element={<Login />} />
            <Route path='/register' element={<Register />} />
            <Route path='/register/complete' element={<RegisterComplete />} />
            <Route path='/app' element={<Protect><App /></Protect>} />
            <Route path='/settings' element={<Protect><Settings /></Protect>} />
            <Route path='/verse-settings' element={<Protect><VerseSettings /></Protect>} />
            <Route path='/connectors/spotify/callback' element={<Protect><SpotifyConnectorCallback /></Protect>} />
            <Route path="/verse/:verseName/*" element={<Protect><VerseNav /></Protect>} />
            <Route path='/viewProfile' element={<Protect><ViewProfile /></Protect>} />
          </Routes>
        </AuthProvider>
    </BrowserRouter>
  </StrictMode>,
);
