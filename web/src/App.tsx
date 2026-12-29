import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { Layout } from './components/Layout.tsx';
import { SessionProvider } from './stellar/session.tsx';
import { BossPage } from './pages/Boss.tsx';
import { PuzzlePage } from './pages/Puzzle.tsx';
import { ItemPage } from './pages/Item.tsx';
import { MarketPage } from './pages/Market.tsx';
import { CollectionPage } from './pages/Collection.tsx';
import { HomePage } from './pages/Home.tsx';
import { StartPage } from './pages/Start.tsx';
import { ExplorePage } from './pages/Explore.tsx';

export function App() {
  return (
    <SessionProvider>
      <BrowserRouter>
        <Layout>
          <Routes>
            <Route path="/" element={<StartPage />} />
            <Route path="/hub" element={<HomePage />} />
            <Route path="/explore" element={<ExplorePage />} />
            <Route path="/boss" element={<BossPage />} />
            <Route path="/puzzle" element={<PuzzlePage />} />
            <Route path="/item/:id" element={<ItemPage />} />
            <Route path="/market" element={<MarketPage />} />
            <Route path="/collection" element={<CollectionPage />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </Layout>
      </BrowserRouter>
    </SessionProvider>
  );
}
