import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { CreatorDashboardScreen } from '@/components/screens/CreatorDashboardScreen';
import { PersonalInfoScreen } from '@/components/screens/PersonalInfoScreen';
import { SalesSummaryScreen } from '@/components/screens/SalesSummaryScreen';

type SubScreen = 'main' | 'edit' | 'sales';

const CreatorPage = () => {
  const navigate = useNavigate();
  const [subScreen, setSubScreen] = useState<SubScreen>('main');

  const content = (() => {
    if (subScreen === 'edit') {
      return <PersonalInfoScreen onBack={() => setSubScreen('main')} />;
    }

    if (subScreen === 'sales') {
      return <SalesSummaryScreen onBack={() => setSubScreen('main')} />;
    }

    return (
      <CreatorDashboardScreen
        onBack={() => navigate('/home')}
        onEditProfile={() => setSubScreen('edit')}
        onViewSales={() => setSubScreen('sales')}
      />
    );
  })();

  return (
    <div className="min-h-screen bg-background w-full">
      <div className="w-full bg-background min-h-screen overflow-x-clip">
        {content}
      </div>
    </div>
  );
};

export default CreatorPage;
