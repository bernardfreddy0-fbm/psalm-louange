import { Outlet } from 'react-router-dom';
import { VideoTabNav } from '@/components/video/VideoTabNav';

export default function VideoLayout() {
  return (
    <div className="flex-1 p-4 lg:p-6">
      <div className="mb-1">
        <h1 className="text-xl font-bold text-foreground">AEFV — Vidéo</h1>
        <p className="text-sm text-muted-foreground">Gestion de l'équipe et des archives vidéo</p>
      </div>
      <VideoTabNav />
      <div className="mt-4">
        <Outlet />
      </div>
    </div>
  );
}
