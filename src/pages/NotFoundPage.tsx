import { Link } from 'react-router-dom';

export default function NotFoundPage() {
  return (
    <div className="min-h-screen flex items-center justify-center bg-[hsl(220_14%_96%)]">
      <div className="text-center">
        <h1 className="text-6xl font-bold text-slate-200">404</h1>
        <p className="text-xl font-semibold text-slate-700 mt-4">Page introuvable</p>
        <p className="text-[hsl(220_8%_55%)] mt-2">Cette page n'existe pas.</p>
        <Link to="/" className="inline-block mt-6 bg-[hsl(224_55%_28%)] text-white px-5 py-2.5 rounded-lg text-sm font-medium hover:bg-[hsl(224_55%_24%)] transition-colors">
          Retour à l'accueil
        </Link>
      </div>
    </div>
  );
}
