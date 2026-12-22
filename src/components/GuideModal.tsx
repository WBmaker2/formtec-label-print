import { BookOpen, Crosshair, History, Printer } from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
import { Modal } from './Modal';

interface GuideModalProps {
  open: boolean;
  onClose: () => void;
}

export function GuideModal({ open, onClose }: GuideModalProps) {
  const openModal = useAppStore((state) => state.openModal);

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="인쇄·정렬 가이드"
      description="폼텍 3114 라벨지에 100% 실제 크기로 맞춰 출력하는 방법입니다."
      size="lg"
      footer={
        <div className="modal-actions modal-actions-split">
          <button
            type="button"
            className="link-btn"
            onClick={() => openModal({ type: 'updates' })}
          >
            <History size={16} aria-hidden="true" />
            업데이트 내역 보기
          </button>
          <div className="modal-actions-right">
            <button type="button" className="btn btn-ghost" onClick={onClose}>
              닫기
            </button>
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => openModal({ type: 'calibration' })}
            >
              <Crosshair size={18} aria-hidden="true" />
              프린터 보정 열기
            </button>
          </div>
        </div>
      }
    >
      <div className="guide">
        <section aria-labelledby="guide-print-title">
          <h3 id="guide-print-title">
            <Printer size={18} aria-hidden="true" />
            1. 프린터로 인쇄하기
          </h3>
          <ol className="guide-steps">
            <li>
              편집기 위쪽의 <strong>프린터로 인쇄</strong>를 누르고 인쇄 범위를 고릅니다.
            </li>
            <li>
              <strong>인쇄 대화상자 열기</strong>를 누르면 운영체제 인쇄 창이 열립니다. 웹앱은 보안
              정책상 프린터를 직접 고를 수 없으므로, 이 창에서 실제 프린터를 선택합니다.
            </li>
            <li>
              인쇄 설정을 <strong>A4 · 세로 · 여백 없음 · 배율 100%(실제 크기)</strong>로 맞추고
              ‘페이지에 맞춤’은 끕니다.
            </li>
            <li>
              라벨 배경색이나 테두리를 썼다면 <strong>배경 그래픽</strong>을 켜고, 날짜·주소가 함께
              찍히지 않도록 <strong>머리글 및 바닥글</strong>은 끕니다.
            </li>
            <li>
              종이에 저장하려면 같은 창에서 프린터 대신 <strong>PDF로 저장</strong>을 선택합니다.
            </li>
          </ol>
        </section>

        <section aria-labelledby="guide-test-title">
          <h3 id="guide-test-title">
            <Crosshair size={18} aria-hidden="true" />
            2. 정렬 테스트와 프린터 보정
          </h3>
          <ol className="guide-steps">
            <li>
              <strong>정렬 테스트 인쇄</strong>로 8칸 외곽선과 100mm 자가 그려진 페이지를 일반 A4에
              출력합니다.
            </li>
            <li>출력물을 3114 라벨지 위에 겹쳐 빛에 비춰 봅니다.</li>
            <li>
              테스트 선이 실제 라벨보다 오른쪽에 있으면 <strong>왼쪽으로</strong>, 왼쪽에 있으면{' '}
              <strong>오른쪽으로</strong> 옮깁니다. 아래에 있으면 <strong>위로</strong>, 위에 있으면{' '}
              <strong>아래로</strong> 옮깁니다.
            </li>
            <li>
              보정값은 프린터 이름·모델별로 이 브라우저에 저장되며, <strong>인쇄에만</strong> 적용됩니다.
              보정 마법사는 ① 프린터 선택 → ② 배율 확인 → ③ 위치 맞추기 → ④ 확인·저장 순서로 진행합니다.
            </li>
            <li>
              같은 프린터를 쓰는 다른 사람과는 <strong>프로필 공유 코드</strong>나 JSON으로 보정값을 주고받을
              수 있습니다. 기기마다 오차가 있으므로 받은 값도 테스트 인쇄로 확인하세요.
            </li>
          </ol>
        </section>

        <section aria-labelledby="guide-install-title">
          <h3 id="guide-install-title">
            <BookOpen size={18} aria-hidden="true" />
            3. 앱으로 설치하기 (선택)
          </h3>
          <ul className="guide-steps">
            <li>
              <strong>Chrome·Edge (PC·Android)</strong>: 주소창의 설치 아이콘을 누르거나 시작 화면의{' '}
              <strong>앱 설치</strong> 버튼을 누르면 홈 화면·바탕화면에 설치됩니다.
            </li>
            <li>
              <strong>iPhone·iPad (Safari)</strong>: 공유 버튼을 누르고 <strong>홈 화면에 추가</strong>를
              선택하세요. 설치 후에는 인터넷이 없어도 저장된 작업으로 라벨을 편집·인쇄할 수 있습니다.
            </li>
            <li>
              새 버전이 준비되면 화면 아래에 <strong>새 버전이 준비되었습니다</strong> 알림이 나타납니다.
              ‘새로고침’을 누르면 최신 버전으로 바뀝니다.
            </li>
          </ul>
        </section>

        <section aria-labelledby="guide-faq-title">
          <h3 id="guide-faq-title">
            <BookOpen size={18} aria-hidden="true" />
            4. 자주 묻는 문제
          </h3>
          <div className="faq-list">
            <details>
              <summary>인쇄 결과가 전체적으로 작게 나와요</summary>
              <p>
                인쇄 대화상자의 배율이 ‘페이지에 맞춤’으로 되어 있을 가능성이 큽니다. 배율을 100% 또는
                실제 크기로 바꾸고, 정렬 테스트 페이지의 100mm 자가 실제로 100mm인지 확인하세요.
              </p>
            </details>
            <details>
              <summary>아래로 갈수록 라벨에서 점점 더 밀려요</summary>
              <p>
                용지 크기가 A4가 아니거나(예: Letter) 배율이 100%가 아닐 때 생깁니다. 용지 크기와 배율을
                먼저 확인하세요. 그래도 칸마다 일정하게 밀리면 X/Y 보정값으로 맞춥니다.
              </p>
            </details>
            <details>
              <summary>빈 라벨에도 테두리나 배경이 인쇄되나요?</summary>
              <p>
                아닙니다. 텍스트·QR·바코드 값이 하나도 없는 라벨은 테두리·배경이 있어도 인쇄하지
                않습니다. 내용이 있는 라벨의 테두리를 없애려면 ‘라벨·시트’ 탭에서 라벨 테두리를 끄세요.
              </p>
            </details>
            <details>
              <summary>보정값이나 템플릿이 다른 컴퓨터에서 보이지 않아요</summary>
              <p>
                보정값과 내 템플릿은 서버가 아닌 지금 사용하는 브라우저에 저장됩니다. 작업 내용은
                ‘라벨·시트’ 탭의 JSON 내보내기로 옮길 수 있지만, 프린터 보정값은 옮겨지지 않으므로 새
                컴퓨터에서 다시 맞춰 주세요.
              </p>
            </details>
            <details>
              <summary>입력한 주소나 전화번호가 서버로 전송되나요?</summary>
              <p>
                아니요. 이 앱은 백엔드가 없는 정적 웹앱이며, 라벨 내용·템플릿·보정값은 모두 브라우저
                안에서만 처리되고 브라우저 저장 공간에 남습니다.
              </p>
            </details>
            <details>
              <summary>QR 코드나 바코드가 라벨에 나오지 않아요</summary>
              <p>
                값이 비어 있거나, 블록이 숨겨져 있거나, CODE128 바코드에 한글·특수문자를 넣은 경우입니다.
                QR은 한글·영문·숫자 모두 가능하지만, 바코드는 영문·숫자·기본 기호(ASCII)만 지원합니다.
              </p>
            </details>
          </div>
        </section>
      </div>
    </Modal>
  );
}
