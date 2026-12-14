import { useStyletron } from "baseui";
import { Modal, ModalBody, ModalHeader, ROLE, SIZE } from "baseui/modal";
import { corners, RADIUS } from "../theme";

/** "Meer uitleg" behind the one-line AI notice under the question box (EU AI Act art. 50, ADR 0014). */
export function AiNoticeDialog({ isOpen, onClose }: { isOpen: boolean; onClose: () => void }) {
  const [css, theme] = useStyletron();
  const p = css({ ...theme.typography.ParagraphMedium, color: theme.colors.contentPrimary, marginTop: 0, marginBottom: theme.sizing.scale500 });
  return (
    <Modal isOpen={isOpen} onClose={onClose} role={ROLE.dialog} size={SIZE.default} closeable animate autoFocus
           overrides={{
             Root: { style: { zIndex: 30 } }, // above the phone panel (15) and menus/tooltips (20)
             Dialog: { style: { ...corners(RADIUS.card), maxWidth: "calc(100vw - 16px)" } },
           }}>
      <ModalHeader>U chat met een AI-systeem</ModalHeader>
      <ModalBody>
        <p className={p}>
          De antwoorden worden geschreven door een taalmodel (kunstmatige intelligentie), op basis van de
          WOR en gepubliceerde uitspraken. Er kijkt geen mens mee voordat u het antwoord ziet.
        </p>
        <p className={p}>
          Antwoorden kunnen fouten bevatten. Ze zijn niet gecontroleerd door een jurist en zijn geen
          juridisch advies. Controleer de gelinkte bronnen, of vraag een juridisch adviseur, voordat u
          erop handelt.
        </p>
        <p className={css({ ...theme.typography.ParagraphSmall, color: theme.colors.contentSecondary, margin: 0 })}>
          Deze melding staat er omdat de Europese AI-verordening (art. 50) dat vraagt: u moet weten dat u
          met AI praat, en antwoorden van AI zijn als zodanig gemarkeerd.
        </p>
      </ModalBody>
    </Modal>
  );
}
