import { cn } from '@/lib/utils';

export type SparkEState =
  | 'greeting'
  | 'helping'
  | 'thinking'
  | 'success'
  | 'diagnosing'
  | 'roadside';

// Coordenadas exactas (%) sobre la hoja única de 6 poses (1 petición HTTP, 0ms al cambiar estado)
const POSE_X_PERCENT: Record<SparkEState, number> = {
  greeting: 4.5,
  helping: 22.5,
  thinking: 41.5,
  success: 58.5,
  diagnosing: 76.5,
  roadside: 95,
};

const STATE_LABELS: Record<SparkEState, string> = {
  greeting: 'Listo para ayudarte',
  helping: 'Opciones rápidas',
  thinking: 'Pensando / Buscando...',
  success: '¡Listo! Acción completada',
  diagnosing: 'Diagnosticando...',
  roadside: 'Asistencia en ruta 24/7',
};

export function SparkEAvatar({
  state = 'greeting',
  size = 'md',
  closeup = true,
  showOnlineDot = false,
  className,
}: {
  state?: SparkEState;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  closeup?: boolean;
  showOnlineDot?: boolean;
  className?: string;
}) {
  const sizeClasses = {
    sm: 'h-9 w-9',
    md: 'h-11 w-11',
    lg: 'h-16 w-16',
    xl: 'h-20 w-20',
  }[size];

  const x = POSE_X_PERCENT[state];
  // closeup enfoca rostro + auriculares; full muestra el cuerpo completo con manos/herramientas
  const bgSize = closeup ? '900% auto' : '640% auto';
  const bgPosY = closeup ? '43%' : '52%';

  return (
    <div
      className={cn(
        'relative shrink-0 rounded-full border-2 border-[#F5B400] bg-[#16181F] shadow-md shadow-black/60',
        sizeClasses,
        className,
      )}
      title={`Chispa Spark-E — ${STATE_LABELS[state]}`}
    >
      <div
        className="h-full w-full rounded-full bg-no-repeat transition-[background-position] duration-300"
        style={{
          backgroundImage: "url('/images/spark-e-sheet.jpg')",
          backgroundSize: bgSize,
          backgroundPosition: `${x}% ${bgPosY}`,
        }}
      />
      {showOnlineDot && (
        <span className="absolute -bottom-0.5 -right-0.5 flex h-3.5 w-3.5 items-center justify-center rounded-full border-2 border-[#0B0B0D] bg-[#25D366]">
          <span className="h-1.5 w-1.5 animate-ping rounded-full bg-white/80" />
        </span>
      )}
    </div>
  );
}

export function getSparkEStatusLabel(state: SparkEState): string {
  return STATE_LABELS[state];
}
