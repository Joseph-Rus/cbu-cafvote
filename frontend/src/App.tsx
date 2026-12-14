import { Route, Routes } from 'react-router-dom';
import { Layout } from './components/Layout';
import AdminPage from './pages/AdminPage';
import { DishPage } from './pages/DishPage';
import { FavoritesPage } from './pages/FavoritesPage';
import LeaderboardPage from './pages/LeaderboardPage';
import { LoginPage } from './pages/LoginPage';
import { MenuPage } from './pages/MenuPage';
import NotFoundPage from './pages/NotFoundPage';
import PollsPage from './pages/PollsPage';
import { ProfilePage } from './pages/ProfilePage';
import { RegisterPage } from './pages/RegisterPage';
import SuggestionsPage from './pages/SuggestionsPage';

export default function App() {
  return (
    <Layout>
      <Routes>
        <Route path="/" element={<MenuPage />} />
        <Route path="/dishes/:id" element={<DishPage />} />
        <Route path="/leaderboard" element={<LeaderboardPage />} />
        <Route path="/polls" element={<PollsPage />} />
        <Route path="/suggestions" element={<SuggestionsPage />} />
        <Route path="/favorites" element={<FavoritesPage />} />
        <Route path="/profile" element={<ProfilePage />} />
        <Route path="/login" element={<LoginPage />} />
        <Route path="/register" element={<RegisterPage />} />
        <Route path="/admin" element={<AdminPage />} />
        <Route path="*" element={<NotFoundPage />} />
      </Routes>
    </Layout>
  );
}
