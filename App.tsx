
import React, { useState } from 'react';
import { HashRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import { Layout } from './components/Layout';
import { CompanyInfo } from './pages/CompanyInfo';
import { Team } from './pages/Team';
import { Portfolio } from './pages/Portfolio';
import { BrochurePreview } from './pages/BrochurePreview';
import { Tools } from './pages/Tools';
import { ProfileGPT } from './pages/ProfileGPT';
import { ReferenceHub } from './pages/ReferenceHub';
import { CompanyProfile, INITIAL_PROFILE } from './types';

function App() {
  const [profile, setProfile] = useState<CompanyProfile>(INITIAL_PROFILE);

  const handleUpdate = (updatedProfile: CompanyProfile) => {
    setProfile(updatedProfile);
  };

  return (
    <Router>
      <Layout>
        <Routes>
          <Route 
            path="/" 
            element={<CompanyInfo data={profile} onUpdate={handleUpdate} />} 
          />
          <Route 
            path="/team" 
            element={<Team data={profile} onUpdate={handleUpdate} />} 
          />
          <Route 
            path="/portfolio" 
            element={<Portfolio data={profile} onUpdate={handleUpdate} />} 
          />
          <Route 
            path="/references" 
            element={<ReferenceHub data={profile} onUpdate={handleUpdate} />} 
          />
          <Route 
            path="/tools" 
            element={<Tools />} 
          />
          <Route 
            path="/tools/profile-gpt" 
            element={<ProfileGPT />} 
          />
          <Route 
            path="/brochure" 
            element={<BrochurePreview data={profile} />} 
          />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Layout>
    </Router>
  );
}

export default App;
