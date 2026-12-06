import { DialogueChatController } from './controller/DialogueChatController';
import { CorrectionCategory } from './model/CorrectionCategory';
import { type Correction } from './model/Correction';
import { DialogueRole } from './model/DialogueRole';
import { type DialogueSession } from './model/DialogueSession';
import { TutorCorrectionMode } from './model/TutorCorrectionMode';
import { TutorLevel } from './model/TutorLevel';
import { TutorScenario } from './model/TutorScenario';
import { LocalSessionStorageService } from './repository/LocalSessionStorageService';
import { RemoteSessionStorageService } from './repository/RemoteSessionStorageService';
import { SpeakerApiClient } from './repository/SpeakerApiClient';
import { AudioQueuePlaybackService } from './service/AudioQueuePlaybackService';
import { DialogueTurnStreamService } from './service/DialogueTurnStreamService';
import { RealtimeTranscriptionStreamService } from './service/RealtimeTranscriptionStreamService';
import { SessionHistoryService } from './service/SessionHistoryService';
import { SessionManagerService } from './service/SessionManagerService';
import { SpeechCaptureService } from './service/SpeechCaptureService';
import { resolveStatusVisualState } from './utils/StatusStateUtils';

const apiBaseUrl = import.meta.env.VITE_API_BASE_URL ?? 'http://localhost:8000';
const speakerApiClient = new SpeakerApiClient(apiBaseUrl);
const audioQueuePlaybackService = new AudioQueuePlaybackService();
const dialogueTurnStreamService = new DialogueTurnStreamService();
const speechCaptureService = new SpeechCaptureService();
const realtimeTranscriptionStreamService = new RealtimeTranscriptionStreamService();
const sessionManagerService = new SessionManagerService();
const localSessionStorageService = new LocalSessionStorageService(window.localStorage);
const remoteSessionStorageService = new RemoteSessionStorageService(apiBaseUrl);
const sessionHistoryService = new SessionHistoryService(remoteSessionStorageService);
const dialogueChatController = new DialogueChatController(
  speakerApiClient,
  audioQueuePlaybackService,
  dialogueTurnStreamService,
  speechCaptureService,
  realtimeTranscriptionStreamService,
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

const recordButton = document.createElement('button');
recordButton.id = 'record-button';
recordButton.className = 'icon-button';
recordButton.setAttribute('aria-label', 'Record speech');
recordButton.textContent = 'рџЋ¤';

const cancelRecordButton = document.createElement('button');
cancelRecordButton.id = 'cancel-record-button';
cancelRecordButton.setAttribute('aria-label', 'Cancel recording');
cancelRecordButton.title = 'Cancel recording';
cancelRecordButton.textContent = 'вњ•';
cancelRecordButton.hidden = true;

const sendButton = document.createElement('button');
sendButton.id = 'send-button';
sendButton.setAttribute('aria-label', 'Send message');
sendButton.textContent = 'в†‘';

const muteButton = document.createElement('button');
muteButton.id = 'mute-button';
muteButton.textContent = 'Mute';

const newSessionButton = document.createElement('button');
newSessionButton.id = 'new-session-button';
newSessionButton.textContent = 'New session';

const messageInput = document.createElement('textarea');
messageInput.id = 'message-input';
messageInput.rows = 4;
messageInput.placeholder = 'Type a message or record your speech...';

const voiceLevelBarElement = document.createElement('div');
voiceLevelBarElement.id = 'voice-level-bar';

const voiceLevelMeterElement = document.createElement('div');
voiceLevelMeterElement.id = 'voice-level-meter';

voiceLevelBarElement.append(voiceLevelMeterElement);

const settingsRow = document.createElement('div');
settingsRow.id = 'settings-row';
settingsRow.append(levelSelect, scenarioSelect, correctionModeSelect, muteButton);

const composerActionsRow = document.createElement('div');
composerActionsRow.id = 'composer-actions-row';
composerActionsRow.append(cancelRecordButton, recordButton, sendButton);

const composerBottomRow = document.createElement('div');
composerBottomRow.id = 'composer-bottom-row';
composerBottomRow.append(settingsRow, composerActionsRow);

const composerElement = document.createElement('section');
composerElement.id = 'composer';
composerElement.append(messageInput, composerBottomRow);

const sessionControlsElement = document.createElement('section');
sessionControlsElement.id = 'session-controls';
const sessionControlsTitle = document.createElement('h3');
sessionControlsTitle.textContent = 'Sessions';
sessionControlsElement.append(sessionControlsTitle, newSessionButton, sessionHistoryElement);

const sidePanelElement = document.createElement('div');
sidePanelElement.id = 'side-panel';
sidePanelElement.append(correctionPanelElement, sessionControlsElement);

const chatColumnElement = document.createElement('div');
chatColumnElement.id = 'chat-column';
chatColumnElement.append(chatHistoryElement, voiceLevelBarElement, statusElement, composerElement);

appRoot.append(chatColumnElement, sidePanelElement);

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
    correctionFragmentLine.textContent = `${correction.originalFragment} в†’ ${correction.correctedText}`;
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

const refreshSessionHistory = async (): Promise<void> => {
  const dialogueSessions = await sessionHistoryService
    .collectSessionHistory()
    .catch((historyError: unknown) => {
      setStatusText(
        `Error: ${historyError instanceof Error ? historyError.message : historyError}`,
      );
      return [] as DialogueSession[];
    });
  sessionHistoryElement.replaceChildren();
  for (const dialogueSession of dialogueSessions) {
    const sessionHistoryItem = document.createElement('div');
    sessionHistoryItem.className = 'session-history-item';
    const sessionOpenButton = document.createElement('button');
    sessionOpenButton.type = 'button';
    sessionOpenButton.className = 'session-open-button';
    const sessionHistoryDate = new Date(dialogueSession.startedAtIso);
    const sessionMessageCount = dialogueSession.messages.filter(
      (message) => message.role === DialogueRole.USER,
    ).length;
    sessionOpenButton.textContent = `${sessionHistoryDate.toLocaleString()} вЂ” ${dialogueSession.tutorScenario.replaceAll('_', ' ')} вЂ” ${sessionMessageCount} replies, ${dialogueSession.corrections.length} corrections`;
    sessionOpenButton.addEventListener('click', () => {
      void handleSessionHistoryItemClicked(dialogueSession.sessionId);
    });
    const sessionDeleteButton = document.createElement('button');
    sessionDeleteButton.type = 'button';
    sessionDeleteButton.className = 'session-delete-button';
    sessionDeleteButton.textContent = 'X';
    sessionDeleteButton.setAttribute('aria-label', 'Delete session');
    sessionDeleteButton.addEventListener('click', (clickEvent: MouseEvent) => {
      clickEvent.stopPropagation();
      void handleSessionHistoryItemDeleted(dialogueSession.sessionId);
    });
    sessionHistoryItem.append(sessionOpenButton, sessionDeleteButton);
    sessionHistoryElement.append(sessionHistoryItem);
  }
};

const handleSessionHistoryItemDeleted = async (deletedSessionId: string): Promise<void> => {
  const isActiveSessionDeleted =
    sessionManagerService.currentSession.sessionId === deletedSessionId &&
    sessionManagerService.currentSession.messages.length > 0;
  await sessionHistoryService.discardSession(deletedSessionId);
  if (isActiveSessionDeleted) {
    dialogueChatController.clearDialogueHistory();
    sessionManagerService.startNewSession(
      levelSelect.value as TutorLevel,
      scenarioSelect.value as TutorScenario,
    );
    renderChatHistory([]);
    renderCorrectionPanel([]);
    setStatusText('Session deleted');
  }
  await refreshSessionHistory();
};

const handleSessionHistoryItemClicked = async (clickedSessionId: string): Promise<void> => {
  if (dialogueChatController.isTutorTurnInFlight) {
    setStatusText('Skipped while tutor is answering');
    return;
  }
  if (sessionManagerService.currentSession.messages.length > 0) {
    await persistCurrentSession();
  }
  const clickedSession = (await sessionHistoryService.collectSessionHistory()).find(
    (dialogueSession) => dialogueSession.sessionId === clickedSessionId,
  );
  if (clickedSession === undefined || clickedSession.messages.length === 0) {
    return;
  }
  sessionManagerService.restoreSession(clickedSession);
  dialogueChatController.restoreDialogueHistory(clickedSession.messages);
  renderChatHistory(clickedSession.messages);
  renderCorrectionPanel(clickedSession.corrections);
  levelSelect.value = clickedSession.tutorLevel;
  scenarioSelect.value = clickedSession.tutorScenario;
  dialogueChatController.setTutorLevel(clickedSession.tutorLevel);
  dialogueChatController.setTutorScenario(clickedSession.tutorScenario);
  setStatusText(`Session from ${new Date(clickedSession.startedAtIso).toLocaleString()} restored`);
};

const persistCurrentSession = async (): Promise<void> => {
  const currentSession = sessionManagerService.currentSession;
  if (currentSession.messages.length === 0) {
    return;
  }
  await sessionHistoryService.persistSession(currentSession).catch((persistError: unknown) => {
    setStatusText(`Error: ${persistError instanceof Error ? persistError.message : persistError}`);
  });
  await refreshSessionHistory();
};

const scrollChatHistoryToLatestMessage = (): void => {
  requestAnimationFrame(() => {
    chatHistoryElement.scrollTop = chatHistoryElement.scrollHeight;
  });
};

const renderChatHistory = (messages: readonly { role: string; text: string }[]): void => {
  chatHistoryElement.replaceChildren();
  const lastMessageIndex = messages.length - 1;
  messages.forEach((message, messageIndex) => {
    const messageRow = document.createElement('div');
    messageRow.className =
      message.role === 'tutor'
        ? 'chat-message-row chat-row-tutor'
        : 'chat-message-row chat-row-user';
    const messageBubble = document.createElement('div');
    messageBubble.className =
      message.role === 'tutor' ? 'chat-bubble chat-bubble-tutor' : 'chat-bubble chat-bubble-user';
    messageBubble.textContent = message.text;
    messageRow.append(messageBubble);
    const isRewindable =
      message.role === 'user' && messageIndex < lastMessageIndex && message.text.trim().length > 0;
    if (isRewindable) {
      const rewindButton = document.createElement('button');
      rewindButton.type = 'button';
      rewindButton.className = 'rewind-button';
      rewindButton.textContent = 'вџІ';
      rewindButton.title = 'Edit this message: rewind here and put the text back into the input';
      rewindButton.addEventListener('click', () => {
        handleRewindClicked(messageIndex);
      });
      messageRow.append(rewindButton);
    }
    chatHistoryElement.append(messageRow);
  });
  scrollChatHistoryToLatestMessage();
};

const handleRewindClicked = (rewindMessageIndex: number): void => {
  const rewindResult = dialogueChatController.rewindDialogueToMessageIndex(rewindMessageIndex);
  if (!rewindResult.isRewound || rewindResult.removedMessage === null) {
    return;
  }
  void persistCurrentSession();
  void refreshSessionHistory();
  messageInput.value = rewindResult.removedMessage.text;
  messageInput.focus();
  setStatusText('Conversation rewound. Edit the message and send it again');
};

const setStatusText = (statusText: string): void => {
  statusIndicatorElement.className = resolveStatusVisualState(statusText);
  statusElement.textContent = '';
  statusElement.append(statusIndicatorElement);
  statusElement.append(statusText);
};

const setRecordButtonLabel = (isRecordingActive: boolean): void => {
  recordButton.textContent = 'рџЋ¤';
  recordButton.className = isRecordingActive ? 'recording-active' : '';
  cancelRecordButton.hidden = !isRecordingActive;
};

const setTutorBusyUiState = (isTutorBusy: boolean): void => {
  recordButton.disabled = isTutorBusy;
  cancelRecordButton.disabled = isTutorBusy;
  if (isTutorBusy) {
    cancelRecordButton.hidden = true;
  }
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
  } else if (messages.length < currentSession.messages.length) {
    sessionManagerService.truncateSessionToMessageCount(messages.length);
    renderCorrectionPanel(sessionManagerService.currentSession.corrections);
  } else {
    renderCorrectionPanel(sessionManagerService.currentSession.corrections);
  }
});
dialogueChatController.bindStatusChanged(setStatusText);
dialogueChatController.bindTutorBusyChanged(setTutorBusyUiState);
dialogueChatController.bindVoiceLevelChanged(setVoiceLevelMeterWidth);
dialogueChatController.bindDraftTextChanged((draftText: string) => {
  messageInput.value = draftText;
  messageInput.focus();
});
dialogueChatController.bindRecordingStateChanged(setRecordButtonLabel);
dialogueChatController.bindCorrectionsAnalyzed((corrections) => {
  sessionManagerService.appendCorrections(corrections);
  renderCorrectionPanel(sessionManagerService.currentSession.corrections);
  void persistCurrentSession();
});

const handleRecordButtonClick = (): void => {
  void dialogueChatController.handleRecordButtonClicked();
};

recordButton.addEventListener('click', () => void handleRecordButtonClick());

cancelRecordButton.addEventListener('click', () => {
  dialogueChatController.handleCancelRecordingClicked();
});

sendButton.addEventListener('click', () => {
  void dialogueChatController.handleSubmitButtonClicked(messageInput.value);
});

messageInput.addEventListener('keydown', (keyboardEvent: KeyboardEvent) => {
  if (keyboardEvent.key === 'Enter' && !keyboardEvent.shiftKey) {
    keyboardEvent.preventDefault();
    void dialogueChatController.handleSubmitButtonClicked(messageInput.value);
  }
});

const handleMuteButtonClick = (): void => {
  const newIsMuted = !audioQueuePlaybackService.isMuted;
  audioQueuePlaybackService.setMuted(newIsMuted);
  muteButton.textContent = newIsMuted ? 'Unmute' : 'Mute';
  if (newIsMuted) {
    dialogueChatController.interruptTutorSpeech();
    setStatusText('Muted: tutor speech is off');
  } else {
    setStatusText('Unmuted: tutor speech is on');
  }
};

muteButton.addEventListener('click', () => {
  handleMuteButtonClick();
});

newSessionButton.addEventListener('click', () => {
  void persistCurrentSession();
  dialogueChatController.clearDialogueHistory();
  sessionManagerService.startNewSession(
    levelSelect.value as TutorLevel,
    scenarioSelect.value as TutorScenario,
  );
  renderChatHistory([]);
  renderCorrectionPanel([]);
  void refreshSessionHistory();
  setStatusText('Session saved. New session started');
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
  void persistCurrentSession();
});

const migrateLocalStorageSessionsToServer = async (): Promise<void> => {
  const localStoredSessionDtos = localSessionStorageService.loadSessionHistory();
  if (localStoredSessionDtos.length === 0) {
    return;
  }
  await sessionHistoryService.migrateLocalStorageSessions(localStoredSessionDtos);
  localSessionStorageService.clearSessionHistory();
  setStatusText('Local sessions migrated to the server');
};

const restoreLatestSession = async (): Promise<void> => {
  await migrateLocalStorageSessionsToServer();
  const restoredSession = (await sessionHistoryService.collectSessionHistory())[0];
  if (restoredSession === undefined || restoredSession.messages.length === 0) {
    await refreshSessionHistory();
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
  await refreshSessionHistory();
};

void restoreLatestSession();

const styleElement = document.createElement('style');
styleElement.textContent = `
  body { font-family: system-ui, sans-serif; margin: 0; background: #f5f7fa; }
  #app { display: flex; gap: 16px; max-width: 1280px; margin: 0 auto; padding: 16px; height: 100vh; box-sizing: border-box; }
  #chat-column { flex: 1; display: flex; flex-direction: column; gap: 8px; min-width: 0; }
  #side-panel { width: 300px; overflow-y: auto; flex-shrink: 0; }
  #settings-row { display: flex; gap: 8px; flex-wrap: wrap; }
  #settings-row select { padding: 8px 12px; border-radius: 999px; border: 1px solid #cbd5e1; background: #ffffff; font-size: 13px; color: #334155; }
  #chat-history { flex: 1 1 0; display: flex; flex-direction: column; gap: 8px; overflow-y: auto; min-height: 0; padding: 8px; background: #ffffff; border: 1px solid #e2e8f0; border-radius: 12px; }
  .chat-bubble { padding: 10px 14px; border-radius: 12px; max-width: 80%; line-height: 1.4; white-space: pre-wrap; word-break: break-word; }
  .chat-bubble-user { background: #dbeafe; }
  .chat-bubble-tutor { background: #f1f5f9; }
  .chat-message-row { display: flex; align-items: flex-end; gap: 6px; max-width: 100%; }
  .chat-row-user { justify-content: flex-end; }
  .chat-row-tutor { justify-content: flex-start; }
  .rewind-button { width: 28px; height: 28px; border-radius: 50%; border: 1px solid #cbd5e1; background: #ffffff; color: #64748b; font-size: 15px; padding: 0; opacity: 0; transition: opacity 120ms linear; }
  .chat-message-row:hover .rewind-button { opacity: 1; }
  .rewind-button:hover { color: #dc2626; border-color: #dc2626; }
  #voice-level-bar { height: 6px; background: #e2e8f0; border-radius: 3px; overflow: hidden; }
  #voice-level-meter { height: 100%; width: 0%; background: #16a34a; transition: width 80ms linear; }
  #status-bar { color: #475569; font-size: 14px; margin: 0; display: flex; align-items: center; gap: 8px; }
  #status-indicator { width: 10px; height: 10px; border-radius: 50%; background: #94a3b8; flex-shrink: 0; }
  #status-indicator.listening { background: #16a34a; }
  #status-indicator.busy { background: #2563eb; animation: status-pulse 1s ease-in-out infinite; }
  #status-indicator.warning { background: #f59e0b; }
  #status-indicator.error { background: #dc2626; }
  @keyframes status-pulse { 0%, 100% { opacity: 1; } 50% { opacity: 0.35; } }
  #composer { display: flex; flex-direction: column; gap: 8px; background: #ffffff; border: 1px solid #e2e8f0; border-radius: 16px; padding: 12px 14px; }
  #composer-bottom-row { display: flex; gap: 10px; align-items: center; justify-content: space-between; }
  #composer-actions-row { display: flex; gap: 8px; align-items: center; }
  #message-input { width: 100%; box-sizing: border-box; padding: 8px 6px; border-radius: 8px; border: none; background: transparent; font-family: inherit; font-size: 15px; resize: vertical; line-height: 1.4; min-height: 44px; color: #0f172a; }
  #message-input:focus { outline: none; }
  #message-input::placeholder { color: #94a3b8; }
  button { padding: 10px 18px; border-radius: 8px; border: none; background: #2563eb; color: white; font-size: 15px; cursor: pointer; }
  button:disabled { background: #94a3b8; cursor: default; }
  #record-button { width: 40px; height: 40px; border-radius: 50%; font-size: 18px; padding: 0; background: #f1f5f9; }
  #record-button:hover { background: #e2e8f0; }
  #record-button.recording-active { background: #dc2626; animation: record-pulse 1.2s ease-in-out infinite; }
  #cancel-record-button { width: 32px; height: 32px; border-radius: 50%; font-size: 14px; padding: 0; background: #f1f5f9; color: #64748b; }
  #cancel-record-button:hover { background: #fee2e2; color: #dc2626; }
  @keyframes record-pulse { 0%, 100% { opacity: 1; } 50% { opacity: 0.6; } }
  #send-button { width: 40px; height: 40px; border-radius: 50%; background: #2563eb; font-size: 18px; font-weight: 700; padding: 0; min-width: 40px; }
  #send-button:hover { background: #1d4ed8; }
  #send-button:disabled { background: #94a3b8; }
  #mute-button { padding: 8px 14px; border-radius: 999px; border: 1px solid #cbd5e1; background: #ffffff; color: #334155; font-size: 13px; }
  #new-session-button { background: #64748b; width: 100%; }
  #correction-panel { display: flex; flex-direction: column; gap: 8px; margin-bottom: 16px; }
  #correction-panel h3 { margin: 0; font-size: 15px; color: #334155; }
  .correction-card { background: #fefce8; border: 1px solid #fde047; border-radius: 12px; padding: 10px 14px; }
  .correction-category { font-size: 12px; font-weight: 600; text-transform: uppercase; color: #a16207; }
  .correction-explanation { color: #57534e; font-size: 14px; margin: 4px 0 0; }
  .correction-card p { margin: 4px 0 0; }
  #session-controls { display: flex; flex-direction: column; gap: 8px; background: #ffffff; border: 1px solid #e2e8f0; border-radius: 12px; padding: 12px; }
  #session-controls h3 { margin: 0; font-size: 15px; color: #334155; }
  #session-history { display: flex; flex-direction: column; gap: 6px; }
  .session-history-item { display: flex; align-items: center; gap: 6px; background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 10px; padding: 4px 6px 4px 4px; }
  .session-open-button { flex: 1; background: transparent; border: none; padding: 8px 10px; font-size: 13px; color: #475569; text-align: left; cursor: pointer; line-height: 1.4; }
  .session-open-button:hover { color: #1d4ed8; }
  .session-delete-button { background: transparent; border: none; color: #94a3b8; font-size: 14px; font-weight: 600; padding: 4px 8px; cursor: pointer; }
  .session-delete-button:hover { color: #dc2626; }
`;
document.head.append(styleElement);
