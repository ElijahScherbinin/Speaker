import { DialogueChatController } from './controller/DialogueChatController';
import { CorrectionCategory } from './model/CorrectionCategory';
import { type Correction } from './model/Correction';
import { DialogueRole } from './model/DialogueRole';
import { type DialogueSession } from './model/DialogueSession';
import { TutorCorrectionMode } from './model/TutorCorrectionMode';
import { TutorLevel } from './model/TutorLevel';
import { TutorScenario } from './model/TutorScenario';
import { LocalSessionStorageService } from './repository/LocalSessionStorageService';
import { DocumentCookieStorage } from './repository/DocumentCookieStorage';
import { RemoteSessionStorageService } from './repository/RemoteSessionStorageService';
import { SpeakerApiClient } from './repository/SpeakerApiClient';
import { UiPreferencesCookieRepository } from './repository/UiPreferencesCookieRepository';
import { AudioQueuePlaybackService } from './service/AudioQueuePlaybackService';
import { DialogueTurnStreamService } from './service/DialogueTurnStreamService';
import { SessionHistoryService } from './service/SessionHistoryService';
import { SessionManagerService } from './service/SessionManagerService';
import { SpeechCaptureService } from './service/SpeechCaptureService';
import { UiPreferencesService } from './service/UiPreferencesService';
import { resolveStatusVisualState } from './utils/StatusStateUtils';
import { METER_FULL_SCALE_RMS } from './utils/SilenceDetectorUtils';

const apiBaseUrl = import.meta.env.VITE_API_BASE_URL ?? 'http://localhost:8000';
const speakerApiClient = new SpeakerApiClient(apiBaseUrl);
const audioQueuePlaybackService = new AudioQueuePlaybackService();
const dialogueTurnStreamService = new DialogueTurnStreamService();
const speechCaptureService = new SpeechCaptureService();
const sessionManagerService = new SessionManagerService();
const localSessionStorageService = new LocalSessionStorageService(window.localStorage);
const remoteSessionStorageService = new RemoteSessionStorageService(apiBaseUrl);
const uiPreferencesCookieRepository = new UiPreferencesCookieRepository(
  new DocumentCookieStorage(window.document),
);
const uiPreferencesService = new UiPreferencesService(uiPreferencesCookieRepository);
const sessionHistoryService = new SessionHistoryService(remoteSessionStorageService);
const dialogueChatController = new DialogueChatController(
  speakerApiClient,
  audioQueuePlaybackService,
  dialogueTurnStreamService,
  speechCaptureService,
  apiBaseUrl,
);

const requireElement = <T extends HTMLElement>(elementSelector: string): T => {
  const foundElement = document.querySelector<T>(elementSelector);
  if (foundElement === null) {
    throw new Error(`Element ${elementSelector} is missing in the page markup`);
  }
  return foundElement;
};

const chatHistoryElement = requireElement<HTMLDivElement>('#chat-history');
const correctionPanelElement = requireElement<HTMLDivElement>('#correction-panel');
const sessionHistoryElement = requireElement<HTMLDivElement>('#session-history');
const statusTextElement = requireElement<HTMLSpanElement>('#status-text');
const statusIndicatorElement = requireElement<HTMLSpanElement>('#status-indicator');
const recordButton = requireElement<HTMLButtonElement>('#record-button');
const cancelRecordButton = requireElement<HTMLButtonElement>('#cancel-record-button');
const sendButton = requireElement<HTMLButtonElement>('#send-button');
const muteButton = requireElement<HTMLButtonElement>('#mute-button');
const newSessionButton = requireElement<HTMLButtonElement>('#new-session-button');
const messageInput = requireElement<HTMLTextAreaElement>('#message-input');
const voiceLevelMeterElement = requireElement<HTMLDivElement>('#voice-level-meter');
const levelSelect = requireElement<HTMLSelectElement>('#tutor-level');
const scenarioSelect = requireElement<HTMLSelectElement>('#tutor-scenario');
const correctionModeSelect = requireElement<HTMLSelectElement>('#tutor-correction-mode');

const fillEnumSelect = <T extends string>(
  enumSelect: HTMLSelectElement,
  enumValues: readonly T[],
  selectedValue: T,
): void => {
  for (const enumValue of enumValues) {
    const enumOption = document.createElement('option');
    enumOption.value = enumValue;
    enumOption.textContent = enumValue.replaceAll('_', ' ');
    if (enumValue === selectedValue) {
      enumOption.selected = true;
    }
    enumSelect.append(enumOption);
  }
};

fillEnumSelect(levelSelect, Object.values(TutorLevel), TutorLevel.PRE_BEGINNER);
fillEnumSelect(scenarioSelect, Object.values(TutorScenario), TutorScenario.FREE_TALK);
fillEnumSelect(
  correctionModeSelect,
  Object.values(TutorCorrectionMode),
  TutorCorrectionMode.GENTLE,
);

const storedUiPreferences = uiPreferencesService.restoreUiPreferences();
const applyMutedUiState = (newIsMuted: boolean): void => {
  muteButton.className = newIsMuted ? 'muted' : '';
  muteButton.setAttribute('aria-label', newIsMuted ? 'Unmute tutor speech' : 'Mute tutor speech');
};
const applyRestoredUiPreferences = (): void => {
  if (storedUiPreferences.tutorLevel !== null) {
    levelSelect.value = storedUiPreferences.tutorLevel;
    dialogueChatController.setTutorLevel(storedUiPreferences.tutorLevel);
  }
  if (storedUiPreferences.tutorScenario !== null) {
    scenarioSelect.value = storedUiPreferences.tutorScenario;
    dialogueChatController.setTutorScenario(storedUiPreferences.tutorScenario);
  }
  if (storedUiPreferences.tutorCorrectionMode !== null) {
    correctionModeSelect.value = storedUiPreferences.tutorCorrectionMode;
    dialogueChatController.setTutorCorrectionMode(storedUiPreferences.tutorCorrectionMode);
  }
  if (storedUiPreferences.isMuted !== null) {
    audioQueuePlaybackService.setMuted(storedUiPreferences.isMuted);
    applyMutedUiState(storedUiPreferences.isMuted);
  }
};
applyRestoredUiPreferences();
const persistCurrentUiPreferences = (): void => {
  uiPreferencesService.persistUiPreferences({
    tutorLevel: levelSelect.value as TutorLevel,
    tutorScenario: scenarioSelect.value as TutorScenario,
    tutorCorrectionMode: correctionModeSelect.value as TutorCorrectionMode,
    isMuted: audioQueuePlaybackService.isMuted,
  });
};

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

const renderSessionHistory = (dialogueSessions: readonly DialogueSession[]): void => {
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
    sessionOpenButton.textContent = `${sessionHistoryDate.toLocaleString()} — ${dialogueSession.tutorScenario.replaceAll('_', ' ')} — ${sessionMessageCount} replies, ${dialogueSession.corrections.length} corrections`;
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

const refreshSessionHistory = async (): Promise<void> => {
  const dialogueSessions = await sessionHistoryService
    .collectSessionHistory()
    .catch((historyError: unknown) => {
      setStatusText(
        `Error: ${historyError instanceof Error ? historyError.message : historyError}`,
      );
      return [] as DialogueSession[];
    });
  renderSessionHistory(dialogueSessions);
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
      rewindButton.title = 'Edit this message: rewind here and put the text back into the input';
      const rewindIcon = document.createElement('span');
      rewindIcon.className = 'rewind-icon';
      rewindButton.append(rewindIcon);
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
  messageInput.value = rewindResult.removedMessage.text;
  messageInput.focus();
  setStatusText('Conversation rewound. Edit the message and send it again');
};

const setStatusText = (statusText: string): void => {
  statusIndicatorElement.className = resolveStatusVisualState(statusText);
  statusTextElement.textContent = statusText;
};

const setRecordButtonLabel = (isRecordingActive: boolean): void => {
  recordButton.className = isRecordingActive ? 'recording-active' : '';
  cancelRecordButton.hidden = !isRecordingActive;
  setRecordingTimerVisible(isRecordingActive);
};

const setTutorBusyUiState = (isTutorBusy: boolean): void => {
  recordButton.disabled = isTutorBusy;
  cancelRecordButton.disabled = isTutorBusy;
  if (isTutorBusy) {
    cancelRecordButton.hidden = true;
  }
};

const recordingTimerElement = requireElement<HTMLSpanElement>('#recording-timer');

const setVoiceLevelMeterWidth = (voiceLevel: number): void => {
  const meterWidthPercent = Math.min(100, Math.round((voiceLevel / METER_FULL_SCALE_RMS) * 100));
  voiceLevelMeterElement.style.width = `${meterWidthPercent}%`;
};

const formatRecordingTimer = (elapsedMs: number): string => {
  const totalSeconds = Math.floor(elapsedMs / 1000);
  const timerMinutes = Math.floor(totalSeconds / 60);
  const timerSeconds = totalSeconds % 60;
  return `${timerMinutes}:${String(timerSeconds).padStart(2, '0')}`;
};

const setRecordingTimerVisible = (isTimerVisible: boolean): void => {
  recordingTimerElement.hidden = !isTimerVisible;
  if (!isTimerVisible) {
    recordingTimerElement.textContent = '0:00';
  }
};

const setRecordingElapsedMs = (elapsedMs: number): void => {
  recordingTimerElement.textContent = formatRecordingTimer(elapsedMs);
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
dialogueChatController.bindDialogueTurnCompleted(() => {
  void persistCurrentSession();
});
dialogueChatController.bindVoiceLevelChanged(setVoiceLevelMeterWidth);
dialogueChatController.bindRecordingElapsedMsChanged(setRecordingElapsedMs);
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
  applyMutedUiState(newIsMuted);
  persistCurrentUiPreferences();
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
  setStatusText('Session saved. New session started');
});

levelSelect.addEventListener('change', () => {
  dialogueChatController.setTutorLevel(levelSelect.value as TutorLevel);
  persistCurrentUiPreferences();
});

scenarioSelect.addEventListener('change', () => {
  dialogueChatController.setTutorScenario(scenarioSelect.value as TutorScenario);
  persistCurrentUiPreferences();
});

correctionModeSelect.addEventListener('change', () => {
  dialogueChatController.setTutorCorrectionMode(correctionModeSelect.value as TutorCorrectionMode);
  persistCurrentUiPreferences();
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
  const dialogueSessions = await sessionHistoryService.collectSessionHistory();
  const restoredSession = dialogueSessions[0];
  if (restoredSession === undefined || restoredSession.messages.length === 0) {
    renderSessionHistory(dialogueSessions);
    return;
  }
  sessionManagerService.restoreSession(restoredSession);
  dialogueChatController.restoreDialogueHistory(restoredSession.messages);
  renderCorrectionPanel(restoredSession.corrections);
  dialogueChatController.setTutorLevel(levelSelect.value as TutorLevel);
  dialogueChatController.setTutorScenario(scenarioSelect.value as TutorScenario);
  setStatusText('Previous session restored');
  renderSessionHistory(dialogueSessions);
};

void restoreLatestSession();
