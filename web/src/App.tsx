import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { Layout } from './components/Layout.tsx';
import { SessionProvider } from './stellar/session.tsx';
import { HomePage } from './pages/Home.tsx';
import { BossPage } from './pages/Boss.tsx';
import { PuzzlePage } from './pages/Puzzle.tsx';
import { ItemPage } from './pages/Item.tsx';
import { MarketPage } from './pages/Market.tsx';

export function App() {
  return (
    <SessionProvider>
      <BrowserRouter>
        <Layout>
          <Routes>
            <Route path="/" element={<HomePage />} />
            <Route path="/boss" element={<BossPage />} />
            <Route path="/puzzle" element={<PuzzlePage />} />
            <Route path="/item/:id" element={<ItemPage />} />
            <Route path="/market" element={<MarketPage />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </Layout>
      </BrowserRouter>
    </SessionProvider>
  );
}
