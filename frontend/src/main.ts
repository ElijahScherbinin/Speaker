import { DialogueChatController } from './controller/DialogueChatController';
import { DialogueSessionMapper } from './mapper/DialogueSessionMapper';
import { CorrectionCategory } from './model/CorrectionCategory';
import { type Correction } from './model/Correction';
import { DialogueRole } from './model/DialogueRole';
import { TutorCorrectionMode } from './model/TutorCorrectionMode';
import { TutorLevel } from './model/TutorLevel';
import { TutorScenario } from './model/TutorScenario';
import { LocalSessionStorageService } from './repository/LocalSessionStorageService';
import { SpeakerApiClient } from './repository/SpeakerApiClient';
import { AudioQueuePlaybackService } from './service/AudioQueuePlaybackService';
import { DialogueTurnStreamService } from './service/DialogueTurnStreamService';
import { SessionManagerService } from './service/SessionManagerService';
import { VoiceActivityDetectionService } from './service/VoiceActivityDetectionService';
import { resolveStatusVisualState } from './utils/StatusStateUtils';

const apiBaseUrl = import.meta.env.VITE_API_BASE_URL ?? 'http://localhost:8000';
const speakerApiClient = new SpeakerApiClient(apiBaseUrl);
const audioQueuePlaybackService = new AudioQueuePlaybackService();
const dialogueTurnStreamService = new DialogueTurnStreamService();
const voiceActivityDetectionService = new VoiceActivityDetectionService();
const sessionManagerService = new SessionManagerService();
const localSessionStorageService = new LocalSessionStorageService(window.localStorage);
const dialogueSessionMapper = new DialogueSessionMapper();
const dialogueChatController = new DialogueChatController(
  speakerApiClient,
  audioQueuePlaybackService,
  dialogueTurnStreamService,
  voiceActivityDetectionService,
  apiBaseUrl,
);

const appRoot = document.querySelector<HTMLDivElement>('#app');
if (appRoot === null) {
  throw new Error('Application root element is missing');
}

const buildEnumSelect = <T extends string>(
  selectId: string,
  enumValues: readonly T[],
  selectedValue: T,
): HTMLSelectElement => {
  const enumSelect = document.createElement('select');
  enumSelect.id = selectId;
  for (const enumValue of enumValues) {
    const enumOption = document.createElement('option');
    enumOption.value = enumValue;
    enumOption.textContent = enumValue.replaceAll('_', ' ');
    if (enumValue === selectedValue) {
      enumOption.selected = true;
    }
    enumSelect.append(enumOption);
  }
  return enumSelect;
};

const levelSelect = buildEnumSelect('tutor-level', Object.values(TutorLevel), TutorLevel.BEGINNER);
const scenarioSelect = buildEnumSelect(
  'tutor-scenario',
  Object.values(TutorScenario),
  TutorScenario.FREE_TALK,
);
const correctionModeSelect = buildEnumSelect(
  'tutor-correction-mode',
  Object.values(TutorCorrectionMode),
  TutorCorrectionMode.GENTLE,
);

const chatHistoryElement = document.createElement('div');
chatHistoryElement.id = 'chat-history';

const correctionPanelElement = document.createElement('div');
correctionPanelElement.id = 'correction-panel';

const sessionHistoryElement = document.createElement('div');
sessionHistoryElement.id = 'session-history';

const statusElement = document.createElement('p');
statusElement.id = 'status-bar';

const statusIndicatorElement = document.createElement('span');
statusIndicatorElement.id = 'status-indicator';

statusElement.append(statusIndicatorElement);
statusElement.append('Ready');

const listenButton = document.createElement('button');
listenButton.id = 'listen-button';
listenButton.textContent = 'Start listening';

const muteButton = document.createElement('button');
muteButton.id = 'mute-button';
muteButton.textContent = 'Mute';

const clearButton = document.createElement('button');
clearButton.id = 'clear-button';
clearButton.textContent = 'Clear chat';

const voiceLevelBarElement = document.createElement('div');
voiceLevelBarElement.id = 'voice-level-bar';

const voiceLevelMeterElement = document.createElement('div');
voiceLevelMeterElement.id = 'voice-level-meter';

voiceLevelBarElement.append(voiceLevelMeterElement);

const controlsRow = document.createElement('div');
controlsRow.append(
  levelSelect,
  scenarioSelect,
  correctionModeSelect,
  listenButton,
  muteButton,
  clearButton,
);

appRoot.append(
  controlsRow,
  voiceLevelBarElement,
  chatHistoryElement,
  correctionPanelElement,
  statusElement,
  sessionHistoryElement,
);

const correctionCategoryLabels: Record<CorrectionCategory, string> = {
  [CorrectionCategory.GRAMMAR]: 'grammar',
  [CorrectionCategory.VOCABULARY]: 'vocabulary',
  [CorrectionCategory.COLLOCATION]: 'collocation',
};

const renderCorrectionPanel = (corrections: readonly Correction[]): void => {
  correctionPanelElement.replaceChildren();
  if (corrections.length === 0) {
    return;
  }
  const correctionPanelTitle = document.createElement('h3');
  correctionPanelTitle.textContent = 'Corrections';
  correctionPanelElement.append(correctionPanelTitle);
  for (const correction of corrections) {
    const correctionCard = document.createElement('div');
    correctionCard.className = 'correction-card';
    const correctionCategoryBadge = document.createElement('span');
    correctionCategoryBadge.className = 'correction-category';
    correctionCategoryBadge.textContent = correctionCategoryLabels[correction.correctionCategory];
    const correctionFragmentLine = document.createElement('p');
    correctionFragmentLine.textContent = `${correction.originalFragment} → ${correction.correctedText}`;
    const correctionExplanationLine = document.createElement('p');
    correctionExplanationLine.className = 'correction-explanation';
    correctionExplanationLine.textContent = correction.explanationText;
    correctionCard.append(
      correctionCategoryBadge,
      correctionFragmentLine,
      correctionExplanationLine,
    );
    correctionPanelElement.append(correctionCard);
  }
};

const renderSessionHistory = (): void => {
  sessionHistoryElement.replaceChildren();
  const storedSessionDtos = localSessionStorageService.loadSessionHistory();
  if (storedSessionDtos.length === 0) {
    return;
  }
  const sessionHistoryTitle = document.createElement('h3');
  sessionHistoryTitle.textContent = 'Past sessions';
  sessionHistoryElement.append(sessionHistoryTitle);
  for (const storedSessionDto of storedSessionDtos) {
    const sessionHistoryItem = document.createElement('div');
    sessionHistoryItem.className = 'session-history-item';
    const sessionHistoryDate = new Date(storedSessionDto.started_at_iso);
    const sessionMessageCount = storedSessionDto.messages.filter(
      (messageDto) => messageDto.role === DialogueRole.USER,
    ).length;
    sessionHistoryItem.textContent = `${sessionHistoryDate.toLocaleString()} — ${storedSessionDto.tutor_scenario.replaceAll('_', ' ')} — ${sessionMessageCount} replies, ${storedSessionDto.corrections.length} corrections`;
    sessionHistoryElement.append(sessionHistoryItem);
  }
};

const persistCurrentSession = (): void => {
  const currentSession = sessionManagerService.currentSession;
  if (currentSession.messages.length === 0) {
    return;
  }
  localSessionStorageService.saveSessionIntoHistory(
    dialogueSessionMapper.toStoredDto(currentSession),
  );
  renderSessionHistory();
};

const renderChatHistory = (messages: readonly { role: string; text: string }[]): void => {
  chatHistoryElement.replaceChildren();
  for (const message of messages) {
    const messageBubble = document.createElement('div');
    messageBubble.className =
      message.role === 'tutor' ? 'chat-bubble chat-bubble-tutor' : 'chat-bubble chat-bubble-user';
    messageBubble.textContent = message.text;
    chatHistoryElement.append(messageBubble);
  }
};

const setStatusText = (statusText: string): void => {
  statusIndicatorElement.className = resolveStatusVisualState(statusText);
  statusElement.textContent = '';
  statusElement.append(statusIndicatorElement);
  statusElement.append(statusText);
};

const setListenButtonLabel = (isListeningActive: boolean): void => {
  listenButton.textContent = isListeningActive ? 'Stop listening' : 'Start listening';
};

const setMuteButtonDisabled = (isTutorBusy: boolean): void => {
  muteButton.disabled = !isTutorBusy;
};

const setVoiceLevelMeterWidth = (voiceLevel: number): void => {
  const meterWidthPercent = Math.min(100, Math.round(voiceLevel * 500));
  voiceLevelMeterElement.style.width = `${meterWidthPercent}%`;
};

dialogueChatController.bindHistoryChanged((messages) => {
  renderChatHistory(messages);
  const currentSession = sessionManagerService.currentSession;
  if (messages.length > currentSession.messages.length) {
    for (const message of messages.slice(currentSession.messages.length)) {
      sessionManagerService.appendMessage(message);
    }
  } else if (messages.length === currentSession.messages.length && messages.length > 0) {
    sessionManagerService.updateLastMessageText(messages.at(-1)?.text ?? '');
  } else {
    sessionManagerService.startNewSession(
      levelSelect.value as TutorLevel,
      scenarioSelect.value as TutorScenario,
    );
    renderCorrectionPanel([]);
  }
});
dialogueChatController.bindStatusChanged(setStatusText);
dialogueChatController.bindTutorBusyChanged(setMuteButtonDisabled);
dialogueChatController.bindVoiceLevelChanged(setVoiceLevelMeterWidth);
dialogueChatController.bindCorrectionsAnalyzed((corrections) => {
  sessionManagerService.appendCorrections(corrections);
  renderCorrectionPanel(sessionManagerService.currentSession.corrections);
  persistCurrentSession();
});

const handleListenButtonClick = async (): Promise<void> => {
  try {
    if (dialogueChatController.isVoiceMonitoringActive) {
      dialogueChatController.handleListeningStopped();
      setListenButtonLabel(false);
      setStatusText('Ready');
    } else {
      await dialogueChatController.handleListeningStarted();
      setListenButtonLabel(true);
      setStatusText('Listening... just speak after the tutor finishes');
    }
  } catch (interactionError) {
    setStatusText(
      `Error: ${interactionError instanceof Error ? interactionError.message : interactionError}`,
    );
  }
};

listenButton.addEventListener('click', () => void handleListenButtonClick());

muteButton.addEventListener('click', () => {
  dialogueChatController.interruptTutorSpeech();
  setStatusText('Muted tutor speech');
});

clearButton.addEventListener('click', () => {
  persistCurrentSession();
  dialogueChatController.clearDialogueHistory();
  sessionManagerService.startNewSession(
    levelSelect.value as TutorLevel,
    scenarioSelect.value as TutorScenario,
  );
  renderCorrectionPanel([]);
  setStatusText('Ready');
});

levelSelect.addEventListener('change', () => {
  dialogueChatController.setTutorLevel(levelSelect.value as TutorLevel);
});

scenarioSelect.addEventListener('change', () => {
  dialogueChatController.setTutorScenario(scenarioSelect.value as TutorScenario);
});

correctionModeSelect.addEventListener('change', () => {
  dialogueChatController.setTutorCorrectionMode(correctionModeSelect.value as TutorCorrectionMode);
});

window.addEventListener('pagehide', () => {
  persistCurrentSession();
});

const restoreLatestSession = (): void => {
  const storedSessionDtos = localSessionStorageService.loadSessionHistory();
  const latestStoredSessionDto = storedSessionDtos[0];
  if (latestStoredSessionDto === undefined) {
    return;
  }
  const restoredSession = dialogueSessionMapper.toDomain(latestStoredSessionDto);
  if (restoredSession === null || restoredSession.messages.length === 0) {
    return;
  }
  sessionManagerService.restoreSession(restoredSession);
  dialogueChatController.restoreDialogueHistory(restoredSession.messages);
  renderCorrectionPanel(restoredSession.corrections);
  levelSelect.value = restoredSession.tutorLevel;
  scenarioSelect.value = restoredSession.tutorScenario;
  dialogueChatController.setTutorLevel(restoredSession.tutorLevel);
  dialogueChatController.setTutorScenario(restoredSession.tutorScenario);
  setStatusText('Previous session restored');
};

restoreLatestSession();

const styleElement = document.createElement('style');
styleElement.textContent = `
  body { font-family: system-ui, sans-serif; max-width: 640px; margin: 0 auto; padding: 16px; background: #f5f7fa; }
  #tutor-level, #tutor-scenario, #tutor-correction-mode { padding: 8px; border-radius: 8px; border: 1px solid #ccc; }
  button { padding: 10px 18px; border-radius: 8px; border: none; background: #2563eb; color: white; font-size: 15px; cursor: pointer; }
  button:disabled { background: #94a3b8; cursor: default; }
  #listen-button { background: #dc2626; }
  #mute-button { background: #64748b; }
  #clear-button { background: #64748b; }
  #voice-level-bar { height: 8px; background: #e2e8f0; border-radius: 4px; margin: 12px 0; overflow: hidden; }
  #voice-level-meter { height: 100%; width: 0%; background: #16a34a; transition: width 80ms linear; }
  #chat-history { display: flex; flex-direction: column; gap: 8px; margin: 16px 0; min-height: 300px; }
  .chat-bubble { padding: 10px 14px; border-radius: 12px; max-width: 80%; line-height: 1.4; }
  .chat-bubble-user { align-self: flex-end; background: #dbeafe; }
  .chat-bubble-tutor { align-self: flex-start; background: #ffffff; border: 1px solid #e2e8f0; }
  #correction-panel { display: flex; flex-direction: column; gap: 8px; margin: 8px 0; }
  #correction-panel h3 { margin: 0; font-size: 15px; color: #334155; }
  .correction-card { background: #fefce8; border: 1px solid #fde047; border-radius: 12px; padding: 10px 14px; }
  .correction-category { font-size: 12px; font-weight: 600; text-transform: uppercase; color: #a16207; }
  .correction-explanation { color: #57534e; font-size: 14px; margin: 4px 0 0; }
  .correction-card p { margin: 4px 0 0; }
  #session-history { margin: 16px 0; display: flex; flex-direction: column; gap: 6px; }
  #session-history h3 { margin: 0; font-size: 15px; color: #334155; }
  .session-history-item { background: #ffffff; border: 1px solid #e2e8f0; border-radius: 10px; padding: 8px 12px; font-size: 13px; color: #475569; }
  #status-bar { color: #475569; font-size: 14px; display: flex; align-items: center; gap: 8px; }
  #status-indicator { width: 10px; height: 10px; border-radius: 50%; background: #94a3b8; flex-shrink: 0; }
  #status-indicator.listening { background: #16a34a; }
  #status-indicator.busy { background: #2563eb; animation: status-pulse 1s ease-in-out infinite; }
  #status-indicator.warning { background: #f59e0b; }
  #status-indicator.error { background: #dc2626; }
  @keyframes status-pulse { 0%, 100% { opacity: 1; } 50% { opacity: 0.35; } }
`;
document.head.append(styleElement);
