import { DialogueChatController } from './controller/DialogueChatController';
import { TutorLevel } from './model/TutorLevel';
import { TutorScenario } from './model/TutorScenario';
import { SpeakerApiClient } from './repository/SpeakerApiClient';
import { AudioQueuePlaybackService } from './service/AudioQueuePlaybackService';
import { DialogueTurnStreamService } from './service/DialogueTurnStreamService';
import { VoiceActivityDetectionService } from './service/VoiceActivityDetectionService';

const apiBaseUrl = import.meta.env.VITE_API_BASE_URL ?? 'http://localhost:8000';
const speakerApiClient = new SpeakerApiClient(apiBaseUrl);
const audioQueuePlaybackService = new AudioQueuePlaybackService();
const dialogueTurnStreamService = new DialogueTurnStreamService();
const voiceActivityDetectionService = new VoiceActivityDetectionService();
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

const levelSelect = document.createElement('select');
levelSelect.id = 'tutor-level';
for (const tutorLevel of Object.values(TutorLevel)) {
  const levelOption = document.createElement('option');
  levelOption.value = tutorLevel;
  levelOption.textContent = tutorLevel;
  if (tutorLevel === TutorLevel.BEGINNER) {
    levelOption.selected = true;
  }
  levelSelect.append(levelOption);
}

const scenarioSelect = document.createElement('select');
scenarioSelect.id = 'tutor-scenario';
for (const tutorScenario of Object.values(TutorScenario)) {
  const scenarioOption = document.createElement('option');
  scenarioOption.value = tutorScenario;
  scenarioOption.textContent = tutorScenario;
  if (tutorScenario === TutorScenario.FREE_TALK) {
    scenarioOption.selected = true;
  }
  scenarioSelect.append(scenarioOption);
}

const chatHistoryElement = document.createElement('div');
chatHistoryElement.id = 'chat-history';

const statusElement = document.createElement('p');
statusElement.id = 'status-bar';
statusElement.textContent = 'Ready';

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
controlsRow.append(levelSelect, scenarioSelect, listenButton, muteButton, clearButton);

appRoot.append(controlsRow, voiceLevelBarElement, chatHistoryElement, statusElement);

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
  statusElement.textContent = statusText;
};

const setListenButtonLabel = (isListeningActive: boolean): void => {
  listenButton.textContent = isListeningActive ? 'Stop listening' : 'Start listening';
};

const setMuteButtonDisabled = (isMuteButtonDisabled: boolean): void => {
  muteButton.disabled = isMuteButtonDisabled;
};

const setVoiceLevelMeterWidth = (voiceLevel: number): void => {
  const meterWidthPercent = Math.min(100, Math.round(voiceLevel * 500));
  voiceLevelMeterElement.style.width = `${meterWidthPercent}%`;
};

dialogueChatController.bindHistoryChanged(renderChatHistory);
dialogueChatController.bindStatusChanged(setStatusText);
dialogueChatController.bindTutorBusyChanged(setMuteButtonDisabled);
dialogueChatController.bindVoiceLevelChanged(setVoiceLevelMeterWidth);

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
  dialogueChatController.clearDialogueHistory();
  setStatusText('Ready');
});

levelSelect.addEventListener('change', () => {
  dialogueChatController.setTutorLevel(levelSelect.value as TutorLevel);
});

scenarioSelect.addEventListener('change', () => {
  dialogueChatController.setTutorScenario(scenarioSelect.value as TutorScenario);
});

const styleElement = document.createElement('style');
styleElement.textContent = `
  body { font-family: system-ui, sans-serif; max-width: 640px; margin: 0 auto; padding: 16px; background: #f5f7fa; }
  #tutor-level, #tutor-scenario { padding: 8px; border-radius: 8px; border: 1px solid #ccc; }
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
  #status-bar { color: #475569; font-size: 14px; }
`;
document.head.append(styleElement);
