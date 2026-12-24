import { useEffect, useRef, type ReactNode } from 'react';
import { ChevronRight, X } from 'lucide-react';
import {
  bins,
  displayDate,
  shortNames,
  type Bin,
  type Pickup,
} from '@/modules/schedule/model';

export function BinIcon({ kind }: { kind: Bin }) {
  const color = bins[kind].color;
  return (
    <svg className="bin" aria-hidden="true" viewBox="0 0 32 38" fill={color}>
      {kind === 'garden' ? (
        <>
          <path d="M24 3c-3 6-14 3-19 13C0 27 9 35 18 32c14-4 12-22 6-29Z" />
          <path
            d="M4 35Q16 24 22 13M13 25l-1-8m3 6 7-2"
            stroke="#fff"
            strokeWidth="2.1"
            fill="none"
            strokeLinecap="round"
          />
        </>
      ) : kind === 'barrel' ? (
        <>
          <rect x="5" y="3" width="22" height="32" rx="6" />
          <path d="M4 10h24M4 26h24" stroke="currentColor" strokeWidth="2.5" />
        </>
      ) : (
        <>
          <rect x="7" y="31" width="5.6" height="6" rx="2.4" fill="#263832" />
          <rect
            x="19.4"
            y="31"
            width="5.6"
            height="6"
            rx="2.4"
            fill="#263832"
          />
          <path d="M4 9h24l-2.6 22q-.3 2-2.6 2H9.2q-2.3 0-2.6-2Z" />
          <path
            d="M21 33h2q2.2 0 2.4-2L28 9h-5zM4 10h24l-.4 3H4.4z"
            fill="#142b24"
            opacity=".17"
          />
          <path
            d="M10 15 11 28m4-13 .4 13"
            stroke="white"
            opacity=".28"
            strokeWidth="2"
            strokeLinecap="round"
          />
          <path d="M4 7 6 4h20l2 3z" />
          <rect x="1" y="6" width="30" height="4.3" rx="2.1" />
          <rect x="11" y="1.5" width="10" height="4.5" rx="2" />
        </>
      )}
    </svg>
  );
}

export function BinGroup({ pickup }: { pickup: Pickup }) {
  return (
    <span className={'bin-group count-' + pickup.bins.length}>
      {pickup.bins.map((kind) => (
        <BinIcon key={kind} kind={kind} />
      ))}
    </span>
  );
}

export function PickupRow({
  pickup,
  onClick,
}: {
  pickup: Pickup;
  onClick: () => void;
}) {
  return (
    <button className="pickup-row" onClick={onClick}>
      <span
        className={
          'bin-tile ' + (pickup.bins.length === 1 ? pickup.bins[0] : 'multi')
        }
      >
        <BinGroup pickup={pickup} />
      </span>
      <span className="row-label">
        <strong>
          {displayDate(pickup.date)},{' '}
          <span>{displayDate(pickup.date, { weekday: 'short' })}</span>
        </strong>
        <span>{shortNames(pickup)}</span>
      </span>
      <ChevronRight className="row-arrow" size={18} />
    </button>
  );
}

export function Modal({
  title,
  children,
  onClose,
}: {
  title: string;
  children: ReactNode;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  return (
    <dialog
      ref={ref}
      aria-labelledby="modal-heading"
      onCancel={onClose}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className="modal-body">
        <div className="modal-head">
          <h2 id="modal-heading">{title}</h2>
          <button aria-label="Закрыть" className="square" onClick={onClose}>
            <X size={20} />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  );
}
