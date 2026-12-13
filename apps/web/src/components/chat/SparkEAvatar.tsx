import { cn } from '@/lib/utils';

export type SparkEState =
  | 'greeting'
  | 'helping'
  | 'thinking'
  | 'success'
  | 'diagnosing'
  | 'roadside';

// Coordenadas exactas (%) sobre la hoja única de 6 poses (1024x576, 1 petición HTTP, 0ms al cambiar estado)
const POSE_X_PERCENT: Record<SparkEState, number> = {
  greeting: 3,
  helping: 22,
  thinking: 41.5,
  success: 58.5,
  diagnosing: 77,
  roadside: 96.5,
};

const STATE_LABELS: Record<SparkEState, string> = {
  greeting: 'Listo para ayudarte',
  helping: 'En línea',
  thinking: 'Pensando...',
  success: '¡Listo!',
  diagnosing: 'Diagnosticando...',
  roadside: 'Asistencia vial 24/7',
};

export function SparkEAvatar({
  state = 'greeting',
  size = 'md',
  closeup = false,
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
    md: 'h-12 w-12',
    lg: 'h-[68px] w-[68px]',
    xl: 'h-20 w-20',
  }[size];

  const x = POSE_X_PERCENT[state];

  return (
    <div
      className={cn(
        'relative flex shrink-0 items-center justify-center rounded-full border-2 border-[#F5B400] bg-[#EDF2F7] shadow-lg shadow-black/60',
        sizeClasses,
        className,
      )}
      title={`Chispa Spark-E — ${STATE_LABELS[state]}`}
    >
      {closeup ? (
        <div
          className="h-full w-full rounded-full bg-no-repeat transition-[background-position] duration-300"
          style={{
            backgroundImage: "url('/images/spark-e-sheet.jpg')",
            backgroundSize: '860% auto',
            backgroundPosition: `${x}% 42%`,
          }}
        />
      ) : (
        /* Marco interno proporcional a 1 pose (52% x 90%) para mostrar cuerpo completo sin recortes ni vecinos */
        <div className="flex h-full w-full items-center justify-center overflow-hidden rounded-full">
          <div
            className="h-[90%] w-[52%] bg-no-repeat transition-[background-position] duration-300"
            style={{
              backgroundImage: "url('/images/spark-e-sheet.jpg')",
              backgroundSize: '600% auto',
              backgroundPosition: `${x}% 51%`,
            }}
          />
        </div>
      )}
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
