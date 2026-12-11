import { Route, Routes } from 'react-router-dom';

export default function App() {
  return (
    <div className="flex min-h-screen flex-col">
      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-8 sm:px-6">
        <Routes>
          <Route path="/" element={<h1 className="text-2xl font-bold text-white">Incubyte Tickets</h1>} />
        </Routes>
      </main>
    </div>
  );
}
