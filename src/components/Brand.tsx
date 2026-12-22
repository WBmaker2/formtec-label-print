interface BrandProps {
  /** 버튼으로 쓸 때 클릭 핸들러 (예: 편집기에서 시작 화면으로) */
  onClick?: () => void;
  asButton?: boolean;
  label?: string;
}

function BrandMark() {
  return (
    <span className="brand-mark" aria-hidden="true">
      {Array.from({ length: 8 }, (_, index) => (
        <span key={index} />
      ))}
    </span>
  );
}

export function Brand({ onClick, asButton = false, label = '3114 라벨프린트' }: BrandProps) {
  const content = (
    <>
      <BrandMark />
      <span className="brand-text">
        <span className="brand-name">3114 라벨프린트</span>
        <span className="brand-sub">Formtec 3114 · A4 8칸</span>
      </span>
    </>
  );
  if (asButton) {
    return (
      <button type="button" className="brand brand-button" onClick={onClick} title="시작 화면으로 이동">
        {content}
        <span className="sr-only">시작 화면으로 이동</span>
      </button>
    );
  }
  return (
    <div className="brand" aria-label={label}>
      {content}
    </div>
  );
}
