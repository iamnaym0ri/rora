import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { Toaster } from 'react-hot-toast';
import {BrowserRouter, Routes, Route} from 'react-router-dom';
import Home from './pages/Home.jsx';
import './index.css'
import App from './App.jsx'
import Protect from './pages/Components/protect.jsx';
import AuthProvider from './Auth.jsx';
import Register from './pages/Register.jsx';
import Settings from './pages/Settings.jsx';
import Activity from './pages/Activity.jsx';
import ViewProfile from './pages/Profile.jsx';
import Anime from './Verses/Anime Verse/anime.jsx';
import Grunge from './Verses/Grunge Verse/grunge.jsx';
import Tech from './Verses/Tech Verse/tech.jsx';


createRoot(document.getElementById('root')).render(
  <StrictMode>
    <BrowserRouter>
       <AuthProvider>
          <Toaster />
          <Routes>
            <Route path='/' element={<Home />} />
            <Route path='/register' element={<Register />} />
            <Route path='/app' element={<Protect><App /></Protect>} />
            <Route path='/settings' element={<Protect><Settings /></Protect>} />
            <Route path='/anime' element={<Protect><Anime /></Protect>} />
            <Route path='/grunge' element={<Protect><Grunge /></Protect>} />
            <Route path='/tech' element={<Protect><Tech /></Protect>} />
            <Route path='/activity' element={<Protect><Activity /></Protect>} />
            <Route path='/viewProfile' element={<Protect><ViewProfile /></Protect>} />
          </Routes>
        </AuthProvider>
    </BrowserRouter>
  </StrictMode>,
);
