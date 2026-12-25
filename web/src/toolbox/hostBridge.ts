import * as React from 'react';
import * as ReactJSXRuntime from 'react/jsx-runtime';
import * as ReactDOM from 'react-dom';
import * as ReactDOMClient from 'react-dom/client';
import * as LucideReact from 'lucide-react';
import * as ApiMod from '../api';
import * as I18nMod from '../i18n';
import * as EditionMod from '../config/edition';
import * as DialogMod from '../components/DialogContext';
import * as CustomSelectMod from '../components/CustomSelect';
import * as MarkdownViewMod from '../components/MarkdownLatexView';
import * as ModelPickerMod from '../components/ModelRoutePicker';
import * as FilePreviewMod from '../components/FilePreviewModal';
import * as ResumeRendererMod from '../components/ResumeRenderer';
import * as QuotesPlayerViewMod from '../components/QuotesPlayerView';
import * as BookUtilsMod from '../utils/bookUtils';
import * as TaskStatusMod from '../utils/taskStatus';
import * as TtsPlayerMod from '../utils/ttsPlayer';
import * as WordAudioMod from '../utils/wordAudio';
import * as ResumeModelMod from '../utils/resumeModel';
import * as QuotesDocModelMod from '../utils/quotesDocModel';
import * as MemoryStoreMod from '../utils/memoryStore';
import * as RingtoneMod from '../utils/ringtone';
import * as SchedulerLocalMod from '../utils/schedulerLocal';
import * as ClipboardMod from '../utils/clipboard';
import * as ContextMenuBusMod from '../utils/contextMenuBus';
import * as InfoVaultModelMod from '../utils/infovaultModel';
import * as RecorderStoreMod from '../utils/recorderStore';
import * as DesktopFilePickerMod from '../utils/desktopFilePicker';
import * as BystanderBusMod from '../utils/bystanderBus';
import * as BystanderEngineMod from '../utils/bystanderEngine';
import * as ImageScanCropMod from '../components/ImageScanCropModal';
import * as VoiceInputMod from '../components/VoiceInputButton';
import * as VaultLinkInputMod from '../components/VaultLinkInput';
import * as ToolNamesMod from '../toolbox/toolNames';
import * as LocalStoreMod from '../services/localStore';

const hostRegistry: Record<string, any> = {
  'react': React,
  'react/jsx-runtime': ReactJSXRuntime,
  'react-dom': ReactDOM,
  'react-dom/client': ReactDOMClient,
  'lucide-react': LucideReact,
  'src/api': ApiMod,
  'src/i18n': I18nMod,
  'src/config/edition': EditionMod,
  'src/components/DialogContext': DialogMod,
  'src/components/CustomSelect': CustomSelectMod,
  'src/components/MarkdownLatexView': MarkdownViewMod,
  'src/components/ModelRoutePicker': ModelPickerMod,
  'src/components/FilePreviewModal': FilePreviewMod,
  'src/components/ResumeRenderer': ResumeRendererMod,
  'src/components/QuotesPlayerView': QuotesPlayerViewMod,
  'src/utils/bookUtils': BookUtilsMod,
  'src/utils/taskStatus': TaskStatusMod,
  'src/utils/ttsPlayer': TtsPlayerMod,
  'src/utils/wordAudio': WordAudioMod,
  'src/utils/resumeModel': ResumeModelMod,
  'src/utils/quotesDocModel': QuotesDocModelMod,
  'src/utils/memoryStore': MemoryStoreMod,
  'src/utils/ringtone': RingtoneMod,
  'src/utils/schedulerLocal': SchedulerLocalMod,
  'src/utils/clipboard': ClipboardMod,
  'src/utils/contextMenuBus': ContextMenuBusMod,
  'src/utils/infovaultModel': InfoVaultModelMod,
  'src/utils/recorderStore': RecorderStoreMod,
  'src/utils/desktopFilePicker': DesktopFilePickerMod,
  'src/utils/bystanderBus': BystanderBusMod,
  'src/utils/bystanderEngine': BystanderEngineMod,
  'src/components/ImageScanCropModal': ImageScanCropMod,
  'src/components/VoiceInputButton': VoiceInputMod,
  'src/components/VaultLinkInput': VaultLinkInputMod,
  'src/toolbox/toolNames': ToolNamesMod,
  'src/services/localStore': LocalStoreMod,
};

(globalThis as any).__LOGOS_HOST__ = hostRegistry;
export default hostRegistry;
