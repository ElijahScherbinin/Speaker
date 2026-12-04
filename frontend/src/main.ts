import { DialogueChatController } from './controller/DialogueChatController';
import { TutorLevel } from './model/TutorLevel';
import { TutorScenario } from './model/TutorScenario';
import { SpeakerApiClient } from './repository/SpeakerApiClient';
import { AudioQueuePlaybackService } from './service/AudioQueuePlaybackService';
import { DialogueTurnStreamService } from './service/DialogueTurnStreamService';
import { SpeechRecorderService } from './service/SpeechRecorderService';
import { VoiceActivityDetectionService } from './service/VoiceActivityDetectionService';

const apiBaseUrl = import.meta.env.VITE_API_BASE_URL ?? 'http://localhost:8000';
const speakerApiClient = new SpeakerApiClient(apiBaseUrl);
const speechRecorderService = new SpeechRecorderService();
const audioQueuePlaybackService = new AudioQueuePlaybackService();
const dialogueTurnStreamService = new DialogueTurnStreamService();
const voiceActivityDetectionService = new VoiceActivityDetectionService();
const dialogueChatController = new DialogueChatController(
  speakerApiClient,
  speechRecorderService,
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

const recordButton = document.createElement('button');
recordButton.id = 'record-button';
recordButton.textContent = 'Start talking';

const clearButton = document.createElement('button');
clearButton.id = 'clear-button';
clearButton.textContent = 'Clear chat';

const stopButton = document.createElement('button');
stopButton.id = 'stop-button';
stopButton.textContent = 'Stop';

const handsFreeToggle = document.createElement('button');
handsFreeToggle.id = 'hands-free-toggle';
handsFreeToggle.textContent = 'Hands-free: off';

const voiceLevelBarElement = document.createElement('div');
voiceLevelBarElement.id = 'voice-level-bar';

const voiceLevelMeterElement = document.createElement('div');
voiceLevelMeterElement.id = 'voice-level-meter';

voiceLevelBarElement.append(voiceLevelMeterElement);

const controlsRow = document.createElement('div');
controlsRow.append(
  levelSelect,
  scenarioSelect,
  recordButton,
  stopButton,
  handsFreeToggle,
  clearButton,
);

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

const setRecordButtonLabel = (isRecordingActive: boolean): void => {
  recordButton.textContent = isRecordingActive ? 'Stop and send' : 'Start talking';
};

const setHandsFreeToggleLabel = (isHandsFreeActive: boolean): void => {
  handsFreeToggle.textContent = isHandsFreeActive ? 'Hands-free: on' : 'Hands-free: off';
};

const setRecordButtonEnabled = (isRecordButtonEnabled: boolean): void => {
  recordButton.disabled = !isRecordButtonEnabled;
};

const setVoiceLevelMeterWidth = (voiceLevel: number): void => {
  const meterWidthPercent = Math.min(100, Math.round(voiceLevel * 500));
  voiceLevelMeterElement.style.width = `${meterWidthPercent}%`;
};

dialogueChatController.bindHistoryChanged(renderChatHistory);
dialogueChatController.bindStatusChanged(setStatusText);
dialogueChatController.bindTutorBusyChanged(setRecordButtonEnabled);
dialogueChatController.bindVoiceLevelChanged(setVoiceLevelMeterWidth);

let isWaitingResponse = false;

const handleRecordButtonClick = async (): Promise<void> => {
  if (isWaitingResponse) {
    return;
  }
  try {
    if (speechRecorderService.isRecordingActive) {
      isWaitingResponse = true;
      setRecordButtonLabel(false);
      await dialogueChatController.handleRecordingStopped();
    } else {
      await dialogueChatController.handleRecordingStarted();
      setRecordButtonLabel(true);
    }
  } catch (interactionError) {
    setStatusText(
      `Error: ${interactionError instanceof Error ? interactionError.message : interactionError}`,
    );
  } finally {
    isWaitingResponse = false;
  }
};

recordButton.addEventListener('click', () => void handleRecordButtonClick());

clearButton.addEventListener('click', () => {
  dialogueChatController.clearDialogueHistory();
  setStatusText('Ready');
});

stopButton.addEventListener('click', () => {
  dialogueChatController.interruptTutorSpeech();
  setStatusText('Ready');
});

handsFreeToggle.addEventListener('click', () => {
  const isHandsFreeTurningOn = !dialogueChatController.isVoiceMonitoringActive;
  if (isHandsFreeTurningOn) {
    void handleHandsFreeTurnedOn();
  } else {
    dialogueChatController.handleHandsFreeTurnedOff();
    setHandsFreeToggleLabel(false);
    setRecordButtonEnabled(true);
    setStatusText('Ready');
  }
});

const handleHandsFreeTurnedOn = async (): Promise<void> => {
  try {
    await dialogueChatController.handleHandsFreeTurnedOn();
    setHandsFreeToggleLabel(true);
    setRecordButtonEnabled(false);
    setStatusText('Hands-free listening... just speak after the tutor finishes');
  } catch (monitoringError) {
    setStatusText(
      `Error: ${monitoringError instanceof Error ? monitoringError.message : monitoringError}`,
    );
  }
};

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
  #record-button { background: #dc2626; }
  #stop-button { background: #64748b; }
  #hands-free-toggle { background: #16a34a; }
  #voice-level-bar { height: 8px; background: #e2e8f0; border-radius: 4px; margin: 12px 0; overflow: hidden; }
  #voice-level-meter { height: 100%; width: 0%; background: #16a34a; transition: width 80ms linear; }
  #clear-button { background: #64748b; }
  #chat-history { display: flex; flex-direction: column; gap: 8px; margin: 16px 0; min-height: 300px; }
  .chat-bubble { padding: 10px 14px; border-radius: 12px; max-width: 80%; line-height: 1.4; }
  .chat-bubble-user { align-self: flex-end; background: #dbeafe; }
  .chat-bubble-tutor { align-self: flex-start; background: #ffffff; border: 1px solid #e2e8f0; }
  #status-bar { color: #475569; font-size: 14px; }
`;
document.head.append(styleElement);
