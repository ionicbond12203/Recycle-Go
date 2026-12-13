import { Ionicons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useAudioRecorder, requestRecordingPermissionsAsync, setAudioModeAsync } from 'expo-audio';
import * as FileSystem from 'expo-file-system/legacy';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
    ActivityIndicator,
    FlatList,
    Keyboard,
    KeyboardAvoidingView,
    Linking,
    Modal,
    Platform,
    ScrollView,
    StyleSheet,
    Text,
    TextInput,
    TouchableOpacity,
    View
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useLanguage } from '../contexts/LanguageContext';
import { useTheme } from '../contexts/ThemeContext';
import { detectContributorAgentAction, type ContributorAgentAction } from '../domain/agent/contributorAgent';
import { askEcoAgent, processVoiceCommand } from '../lib/gemini';

interface Message {
    id: string;
    text: string;
    sender: 'user' | 'bot';
    showContactButtons?: boolean;
}

interface EcoBotProps {
    visible: boolean;
    onClose: () => void;
    onScan?: () => void;
    onOpenCart?: () => void;
    onViewProfile?: () => void;
    onTrack?: () => void;
    onRequestPickup?: () => void;
    onOptimizeRoute?: (mode: 'standard' | 'green') => void;
    onMarkArrived?: () => void;
    userStats?: { points: number, savedCO2: string, recycled: string };
    cartItemCount?: number;
    isPickupActive?: boolean;
    initialMessage?: string;
}

interface QuickAction {
    label: string;
    prompt: string;
    icon: keyof typeof Ionicons.glyphMap;
    localAction?: ContributorAgentAction | 'fastRoute' | 'greenRoute' | 'arrived';
}

const CHAT_HISTORY_LIMIT = 30;

const getStorageKey = (isCollector: boolean, language: string) => `ecobot-chat-${isCollector ? 'collector' : 'contributor'}-${language}`;

const getContributorSuggestions = (t: (key: string) => string) => [
    t('ecobot.suggestions.recyclePizza'),
    t('ecobot.suggestions.openScanner'),
    t('ecobot.suggestions.earnMore'),
    t('ecobot.suggestions.trackCollector'),
    t('ecobot.suggestions.eWaste'),
    t('ecobot.suggestions.cleanContainers')
];

const getCollectorSuggestions = (t: (key: string) => string) => [
    t('ecobot.suggestions.optimizeRoute'),
    t('ecobot.suggestions.greenRoute'),
    t('ecobot.suggestions.arrived'),
    t('ecobot.suggestions.earnings'),
    t('ecobot.suggestions.beforeCollection'),
    t('ecobot.suggestions.verifyWeight')
];

const getWelcomeMessage = (isCollector: boolean, t: (key: string) => string) => (
    isCollector
        ? t('ecobot.welcomeCollector')
        : t('ecobot.welcomeContributor')
);

const sanitizeAgentReply = (reply: string) => (
    reply
        .replace('[CONTACT_ACTION]', '')
        .replace('[ACTION_SCAN]', '')
        .replace('[ACTION_OPEN_CART]', '')
        .replace('[ACTION_VIEW_PROFILE]', '')
        .replace('[ACTION_TRACK_DRIVER]', '')
        .replace('[ACTION_REQUEST_PICKUP]', '')
        .replace('[ACTION_REOPTIMIZE_FAST]', '')
        .replace('[ACTION_REOPTIMIZE_GREEN]', '')
        .replace('[ACTION_ARRIVED]', '')
        .replace('[ACTION_EARNINGS]', '')
        .trim()
);

const isAiServiceLimitReply = (reply: string) => (
    /api encountered an error|high demand|quota|rate limit|all my brain cores|rate_limit/i.test(reply)
);

const styles = StyleSheet.create({
    container: { flex: 1 },
    header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 20, paddingVertical: 16, borderBottomWidth: 1 },
    botIcon: { width: 46, height: 46, borderRadius: 23, justifyContent: 'center', alignItems: 'center', marginRight: 14 },
    titleRow: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
    title: { fontSize: 19, fontWeight: '800' },
    roleBadge: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999 },
    roleBadgeText: { fontSize: 10, fontWeight: '800', letterSpacing: 0.5 },
    subtitle: { fontSize: 12, marginTop: 2 },
    headerActions: { flexDirection: 'row', gap: 6 },
    headerButton: { width: 36, height: 36, borderRadius: 18, justifyContent: 'center', alignItems: 'center' },
    listContent: { padding: 16, paddingBottom: 20 },
    bubbleWrapper: { marginBottom: 12 },
    bubble: { maxWidth: '84%', paddingHorizontal: 14, paddingVertical: 12, borderRadius: 18 },
    userBubble: { alignSelf: 'flex-end', borderBottomRightRadius: 4 },
    botBubble: { alignSelf: 'flex-start', borderBottomLeftRadius: 4, shadowColor: '#000', shadowOpacity: 0.08, shadowRadius: 8, elevation: 2 },
    msgText: { fontSize: 15, lineHeight: 22 },
    typingRow: { flexDirection: 'row', alignItems: 'center', gap: 8, minWidth: 72 },
    typingText: { fontSize: 13, fontWeight: '600' },
    actionContainer: { flexDirection: 'row', marginTop: 8, gap: 8, flexWrap: 'wrap' },
    actionBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 20, borderWidth: 1 },
    actionText: { fontSize: 13, fontWeight: '600' },
    quickPanel: { marginHorizontal: 16, marginTop: 12, marginBottom: 4, padding: 14, borderRadius: 18, borderWidth: 1 },
    quickTitle: { fontSize: 13, fontWeight: '800', marginBottom: 10, textTransform: 'uppercase', letterSpacing: 0.4 },
    quickGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    quickAction: { flexDirection: 'row', alignItems: 'center', gap: 7, paddingHorizontal: 12, paddingVertical: 9, borderRadius: 16, borderWidth: 1 },
    quickActionText: { fontSize: 13, fontWeight: '700' },
    suggestionsWrapper: { paddingVertical: 10, borderTopWidth: 1, borderTopColor: 'transparent' },
    suggestionsContainer: { paddingHorizontal: 15, gap: 10 },
    suggestionChip: { flexDirection: 'row', alignItems: 'center', gap: 7, paddingHorizontal: 14, paddingVertical: 9, borderRadius: 18, borderWidth: 1 },
    suggestionText: { fontSize: 13, fontWeight: '700' },
    inputContainer: { flexDirection: 'row', paddingHorizontal: 12, paddingTop: 10, borderTopWidth: 1, alignItems: 'center' },
    input: { flex: 1, borderRadius: 24, paddingHorizontal: 18, paddingVertical: 12, marginRight: 8, fontSize: 15 },
    sendBtn: { width: 46, height: 46, borderRadius: 23, justifyContent: 'center', alignItems: 'center' }
});

const ChatHeader = React.memo(({
    colors,
    isCollector,
    t,
    onClearChat,
    onClose
}: {
    colors: any;
    isCollector: boolean;
    t: (key: string) => string;
    onClearChat: () => void;
    onClose: () => void;
}) => (
    <View style={[styles.header, { backgroundColor: colors.card, borderBottomColor: colors.border }]}>
        <View style={[styles.botIcon, { backgroundColor: colors.badgeBackground }]}>
            <Ionicons name="sparkles" size={23} color={colors.primary} />
        </View>

        <View style={{ flex: 1 }}>
            <View style={styles.titleRow}>
                <Text style={[styles.title, { color: colors.text }]}>EcoBot</Text>
                <View style={[styles.roleBadge, { backgroundColor: colors.backgroundSecondary }]}>
                    <Text style={[styles.roleBadgeText, { color: colors.primary }]}>
                        {(isCollector ? t('auth.roles.collector') : t('auth.roles.contributor')).toUpperCase()}
                    </Text>
                </View>
            </View>
            <Text style={[styles.subtitle, { color: colors.textSecondary }]}>{t('ecobot.subtitle')}</Text>
        </View>

        <View style={styles.headerActions}>
            <TouchableOpacity style={[styles.headerButton, { backgroundColor: colors.backgroundSecondary }]} onPress={onClearChat}>
                <Ionicons name="refresh-outline" size={19} color={colors.textSecondary} />
            </TouchableOpacity>
            <TouchableOpacity style={[styles.headerButton, { backgroundColor: colors.backgroundSecondary }]} onPress={onClose}>
                <Ionicons name="close" size={20} color={colors.textSecondary} />
            </TouchableOpacity>
        </View>
    </View>
));
ChatHeader.displayName = 'ChatHeader';

const MessageBubble = React.memo(({ item, colors, t }: { item: Message; colors: any; t: (key: string) => string }) => (
    <View style={styles.bubbleWrapper}>
        <View style={[
            styles.bubble,
            item.sender === 'user'
                ? [styles.userBubble, { backgroundColor: colors.userBubble }]
                : [styles.botBubble, { backgroundColor: colors.botBubble }]
        ]}>
            {item.sender === 'bot' && item.text.length === 0 ? (
                <View style={styles.typingRow}>
                    <ActivityIndicator size="small" color={colors.primary} />
                    <Text style={[styles.typingText, { color: colors.textSecondary }]}>{t('ecobot.thinking')}</Text>
                </View>
            ) : (
                <Text style={[
                    styles.msgText,
                    { color: item.sender === 'user' ? colors.textInverse : colors.text }
                ]}>
                    {item.text}
                </Text>
            )}
        </View>

        {item.showContactButtons && (
            <View style={styles.actionContainer}>
                <TouchableOpacity
                    style={[styles.actionBtn, { backgroundColor: colors.card, borderColor: colors.primary }]}
                    onPress={() => Linking.openURL('mailto:ionicb83@gmail.com')}
                >
                    <Ionicons name="mail-outline" size={16} color={colors.primary} />
                    <Text style={[styles.actionText, { color: colors.primary }]}>Email IONIC</Text>
                </TouchableOpacity>
                <TouchableOpacity
                    style={[styles.actionBtn, { backgroundColor: colors.card, borderColor: colors.primary }]}
                    onPress={() => Linking.openURL('https://github.com/ionicbond12203/Recycle-Go')}
                >
                    <Ionicons name="logo-github" size={16} color={colors.primary} />
                    <Text style={[styles.actionText, { color: colors.primary }]}>GitHub Repo</Text>
                </TouchableOpacity>
            </View>
        )}
    </View>
));
MessageBubble.displayName = 'MessageBubble';

export default function EcoBot({
    visible,
    onClose,
    onScan,
    onOpenCart,
    onViewProfile,
    onTrack,
    onRequestPickup,
    onOptimizeRoute,
    onMarkArrived,
    userStats,
    cartItemCount = 0,
    isPickupActive = false,
    initialMessage
}: EcoBotProps) {
    const { colors } = useTheme();
    const { t, language } = useLanguage();
    const insets = useSafeAreaInsets();
    const isCollector = !!(onOptimizeRoute || onMarkArrived);
    const storageKey = getStorageKey(isCollector, language);

    const [messages, setMessages] = useState<Message[]>([]);
    const [inputText, setInputText] = useState('');
    const [suggestions, setSuggestions] = useState<string[]>([]);
    const [isStreaming, setIsStreaming] = useState(false);
    const [isRecording, setIsRecording] = useState(false);
    const [isKeyboardVisible, setIsKeyboardVisible] = useState(false);
    const [keyboardResetKey, setKeyboardResetKey] = useState(0);

    const flatListRef = useRef<FlatList<Message>>(null);
    const inputRef = useRef<React.ComponentRef<typeof TextInput>>(null);
    const hasHydratedRef = useRef(false);
    const liveClient = useRef<any>(null);

    const geminiAudioOptions = {
        extension: Platform.OS === 'ios' ? '.wav' : '.m4a',
        sampleRate: 16000,
        numberOfChannels: 1,
        bitRate: 256000,
        android: {
            outputFormat: 'mpeg4' as any,
            audioEncoder: 'aac' as any
        },
        ios: {
            outputFormat: 'lpcm' as any,
            audioQuality: 127,
            linearPCMBitDepth: 16,
            linearPCMIsBigEndian: false,
            linearPCMIsFloat: false
        }
    };

    const recorder = useAudioRecorder(geminiAudioOptions as any);

    const quickActions: QuickAction[] = useMemo(() => (
        isCollector
            ? [
                { label: t('ecobot.quick.fastRoute'), prompt: t('ecobot.prompts.fastRoute'), icon: 'navigate-outline', localAction: 'fastRoute' },
                { label: t('ecobot.quick.greenRoute'), prompt: t('ecobot.prompts.greenRoute'), icon: 'leaf-outline', localAction: 'greenRoute' },
                { label: t('ecobot.quick.arrived'), prompt: t('ecobot.prompts.arrived'), icon: 'checkmark-circle-outline', localAction: 'arrived' },
                { label: t('ecobot.quick.weightHelp'), prompt: t('ecobot.prompts.weightHelp'), icon: 'scale-outline' }
            ]
            : [
                { label: t('ecobot.quick.scanItem'), prompt: t('ecobot.prompts.scanItem'), icon: 'camera-outline', localAction: 'scan' },
                { label: t('ecobot.quick.cart'), prompt: t('ecobot.prompts.cart'), icon: 'cart-outline', localAction: 'cart' },
                { label: t('tracking.confirmPickup'), prompt: t('tracking.shareInstruction'), icon: 'location-outline', localAction: 'requestPickup' },
                { label: t('ecobot.quick.prepareItems'), prompt: t('ecobot.prompts.prepareItems'), icon: 'water-outline' },
                { label: t('ecobot.quick.trackPickup'), prompt: t('ecobot.prompts.trackPickup'), icon: 'map-outline', localAction: 'track' }
            ]
    ), [isCollector, t]);

    const triggerActionsFromReply = (reply: string) => {
        if (reply.includes('[ACTION_SCAN]') && onScan) {
            setTimeout(onScan, 800);
        } else if (reply.includes('[ACTION_OPEN_CART]') && onOpenCart) {
            setTimeout(onOpenCart, 800);
        } else if (reply.includes('[ACTION_VIEW_PROFILE]') && onViewProfile) {
            setTimeout(onViewProfile, 800);
        } else if (reply.includes('[ACTION_TRACK_DRIVER]') && onTrack) {
            setTimeout(onTrack, 800);
        } else if (reply.includes('[ACTION_REQUEST_PICKUP]') && onRequestPickup) {
            setTimeout(onRequestPickup, 800);
        } else if (reply.includes('[ACTION_REOPTIMIZE_FAST]') && onOptimizeRoute) {
            setTimeout(() => onOptimizeRoute('standard'), 800);
        } else if (reply.includes('[ACTION_REOPTIMIZE_GREEN]') && onOptimizeRoute) {
            setTimeout(() => onOptimizeRoute('green'), 800);
        } else if (reply.includes('[ACTION_ARRIVED]') && onMarkArrived) {
            setTimeout(onMarkArrived, 800);
        }
    };

    const resetChat = async () => {
        const welcome: Message = { id: Date.now().toString(), text: getWelcomeMessage(isCollector, t), sender: 'bot' };
        setMessages([welcome]);
        setSuggestions((isCollector ? getCollectorSuggestions(t) : getContributorSuggestions(t)).slice(0, 3));
        await AsyncStorage.setItem(storageKey, JSON.stringify([welcome]));
    };

    const runLocalAction = (action: QuickAction['localAction']) => {
        if (!action) return false;

        if (action === 'scan' && onScan) {
            setTimeout(onScan, 500);
            return t('ecobot.localReplies.scan');
        }

        if (action === 'cart' && onOpenCart) {
            setTimeout(onOpenCart, 500);
            return t('ecobot.localReplies.cart');
        }

        if (action === 'track' && onTrack) {
            setTimeout(onTrack, 500);
            return t('ecobot.localReplies.track');
        }

        if (action === 'profile' && onViewProfile) {
            setTimeout(onViewProfile, 500);
            return t('profile.title');
        }

        if (action === 'requestPickup' && onRequestPickup) {
            setTimeout(onRequestPickup, 500);
            return isPickupActive
                ? t('tracking.locationShared')
                : t('tracking.shareInstruction');
        }

        if (action === 'fastRoute' && onOptimizeRoute) {
            setTimeout(() => onOptimizeRoute('standard'), 500);
            return t('ecobot.localReplies.fastRoute');
        }

        if (action === 'greenRoute' && onOptimizeRoute) {
            setTimeout(() => onOptimizeRoute('green'), 500);
            return t('ecobot.localReplies.greenRoute');
        }

        if (action === 'arrived' && onMarkArrived) {
            setTimeout(onMarkArrived, 500);
            return t('ecobot.localReplies.arrived');
        }

        return false;
    };

    const detectLocalIntent = (text: string): QuickAction['localAction'] | undefined => {
        const lower = text.toLowerCase();

        if (!isCollector) return detectContributorAgentAction(text);
        if (isCollector && /\b(fast|fastest|standard|speed)\b/.test(lower) && /\b(route|optimize|navigation)\b/.test(lower)) return 'fastRoute';
        if (isCollector && /\b(green|eco|fuel|co2)\b/.test(lower) && /\b(route|optimize|navigation)\b/.test(lower)) return 'greenRoute';
        if (isCollector && /\b(arrived|reached|i am here|i'm here)\b/.test(lower)) return 'arrived';

        return undefined;
    };

    const handleQuickAction = (action: QuickAction) => {
        const localReply = runLocalAction(action.localAction);
        if (localReply) {
            const now = Date.now();
            setMessages(prev => [
                ...prev,
                { id: now.toString(), text: action.prompt, sender: 'user' },
                { id: (now + 1).toString(), text: localReply, sender: 'bot' }
            ]);
            setSuggestions([]);
            return;
        }

        handleSend(action.prompt);
    };

    useEffect(() => {
        if (!visible) {
            if (liveClient.current) {
                liveClient.current.close();
                liveClient.current = null;
            }
            hasHydratedRef.current = false;
            setIsKeyboardVisible(false);
            setKeyboardResetKey((key) => key + 1);
            return;
        }

        const baseSuggestions = isCollector ? getCollectorSuggestions(t) : getContributorSuggestions(t);
        setSuggestions([...baseSuggestions].sort(() => 0.5 - Math.random()).slice(0, 3));

        const hydrateMessages = async () => {
            if (initialMessage) {
                setMessages([{ id: Date.now().toString(), text: initialMessage, sender: 'bot' }]);
                hasHydratedRef.current = true;
                return;
            }

            try {
                const saved = await AsyncStorage.getItem(storageKey);
                const parsed = saved ? JSON.parse(saved) as Message[] : [];

                if (Array.isArray(parsed) && parsed.length > 0) {
                    setMessages(parsed.slice(-CHAT_HISTORY_LIMIT));
                } else {
                    setMessages([{ id: Date.now().toString(), text: getWelcomeMessage(isCollector, t), sender: 'bot' }]);
                }
            } catch (error) {
                console.warn('Failed to load EcoBot history', error);
                setMessages([{ id: Date.now().toString(), text: getWelcomeMessage(isCollector, t), sender: 'bot' }]);
            } finally {
                hasHydratedRef.current = true;
            }
        };

        hydrateMessages();

        import('../lib/geminiLive').then(({ GeminiLiveClient }) => {
            liveClient.current = new GeminiLiveClient(() => undefined);
        }).catch((error) => {
            console.warn('Gemini Live warmup skipped', error);
        });
    }, [visible, initialMessage, isCollector, storageKey, t]);

    useEffect(() => {
        if (Platform.OS !== 'android') return;

        const showSubscription = Keyboard.addListener('keyboardDidShow', () => {
            setIsKeyboardVisible(true);
        });
        const hideSubscription = Keyboard.addListener('keyboardDidHide', () => {
            inputRef.current?.blur();
            setIsKeyboardVisible(false);
            setKeyboardResetKey((key) => key + 1);
        });

        return () => {
            showSubscription.remove();
            hideSubscription.remove();
        };
    }, []);

    useEffect(() => {
        if (!visible || !hasHydratedRef.current || messages.length === 0) return;

        const trimmedMessages = messages.slice(-CHAT_HISTORY_LIMIT);
        AsyncStorage.setItem(storageKey, JSON.stringify(trimmedMessages)).catch((error) => {
            console.warn('Failed to save EcoBot history', error);
        });
    }, [messages, storageKey, visible]);

    const handleVoiceRecord = async () => {
        try {
            if (isRecording) {
                setIsRecording(false);
                await recorder.stop();
                const uri = recorder.uri;
                if (!uri) return;

                const botMsgId = Date.now().toString();
                setMessages(prev => [...prev, { id: botMsgId, text: t('ecobot.processingVoice'), sender: 'bot' }]);

                const base64 = await FileSystem.readAsStringAsync(uri, { encoding: 'base64' as any });
                const responseStr = await processVoiceCommand(base64, Platform.OS === 'ios' ? 'audio/wav' : 'audio/mp4');
                const result = JSON.parse(responseStr);

                let finalText = t('ecobot.voiceUnderstandFailed');

                if (result.error) {
                    if (result.code === 429) {
                        finalText = t('ecobot.aiBusy').replace('{seconds}', String(result.retryAfter || 10));
                    } else {
                        finalText = t('ecobot.oops').replace('{message}', result.message || t('ecobot.connectionTrouble'));
                    }
                } else if (result.action || result.responseMsg) {
                    finalText = result.responseMsg || `Triggered: ${result.action}`;

                    if (result.action === '[ACTION_SCAN]' && onScan) setTimeout(onScan, 800);
                    else if (result.action === '[ACTION_OPEN_CART]' && onOpenCart) setTimeout(onOpenCart, 800);
                    else if (result.action === '[ACTION_VIEW_PROFILE]' && onViewProfile) setTimeout(onViewProfile, 800);
                    else if (result.action === '[ACTION_TRACK_DRIVER]' && onTrack) setTimeout(onTrack, 800);
                    else if ((result.action === 'schedulePickup' || result.action === '[ACTION_REQUEST_PICKUP]') && onRequestPickup) setTimeout(onRequestPickup, 800);
                    else if (result.action === '[ACTION_REOPTIMIZE_FAST]' && onOptimizeRoute) setTimeout(() => onOptimizeRoute('standard'), 800);
                    else if (result.action === '[ACTION_REOPTIMIZE_GREEN]' && onOptimizeRoute) setTimeout(() => onOptimizeRoute('green'), 800);
                    else if (result.action === '[ACTION_ARRIVED]' && onMarkArrived) setTimeout(onMarkArrived, 800);
                }

                setMessages(prev => prev.map(m => m.id === botMsgId ? { ...m, text: finalText } : m));
            } else {
                const permission = await requestRecordingPermissionsAsync();
                if (!permission.granted) {
                    setMessages(prev => [...prev, { id: Date.now().toString(), text: t('ecobot.microphonePermission'), sender: 'bot' }]);
                    return;
                }

                await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
                await recorder.prepareToRecordAsync();
                recorder.record();
                setIsRecording(true);
            }
        } catch (err) {
            console.error('Voice record failed', err);
            setIsRecording(false);
            setMessages(prev => [...prev, { id: Date.now().toString(), text: t('ecobot.voiceCommandFailed'), sender: 'bot' }]);
        }
    };

    const handleSend = async (overrideText?: string) => {
        const textToSend = (overrideText || inputText).trim();
        if (!textToSend || isStreaming) return;

        const localIntent = detectLocalIntent(textToSend);
        const localReply = runLocalAction(localIntent);
        if (localReply) {
            const now = Date.now();
            setMessages(prev => [
                ...prev,
                { id: now.toString(), text: textToSend, sender: 'user' },
                { id: (now + 1).toString(), text: localReply, sender: 'bot' }
            ]);
            setInputText('');
            setSuggestions([]);
            return;
        }

        const userMsg: Message = { id: Date.now().toString(), text: textToSend, sender: 'user' };
        const botMsgId = (Date.now() + 1).toString();
        const botMsg: Message = { id: botMsgId, text: '', sender: 'bot' };
        const nextMessages = [...messages, userMsg, botMsg];

        setMessages(nextMessages);
        setInputText('');
        setSuggestions([]);
        setIsStreaming(true);

        try {
            const finalReply = await askEcoAgent(textToSend, messages, userStats, {
                role: isCollector ? 'collector' : 'contributor',
                cartItemCount,
                isPickupActive,
            });
            const hasAction = finalReply.includes('[CONTACT_ACTION]');

            triggerActionsFromReply(finalReply);

            const cleanFinal = isAiServiceLimitReply(finalReply)
                ? t('ecobot.aiAssistantBusy')
                : sanitizeAgentReply(finalReply) || t('ecobot.done');
            setMessages(prev =>
                prev.map(m =>
                    m.id === botMsgId
                        ? { ...m, text: cleanFinal, showContactButtons: hasAction }
                        : m
                )
            );
        } catch (error) {
            console.error('Chat error:', error);
            setMessages(prev =>
                prev.map(m =>
                    m.id === botMsgId
                        ? { ...m, text: t('ecobot.assistantConnectionTrouble') }
                        : m
                )
            );
        } finally {
            setIsStreaming(false);
        }
    };

    return (
        <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
            <View style={[styles.container, { paddingTop: Platform.OS === 'android' ? Math.max(insets.top, 28) : 0, backgroundColor: colors.backgroundSecondary }]}>
                <ChatHeader
                    colors={colors}
                    isCollector={isCollector}
                    t={t}
                    onClearChat={resetChat}
                    onClose={onClose}
                />

                <KeyboardAvoidingView
                    key={Platform.OS === 'android' ? `android-keyboard-${keyboardResetKey}` : 'ios-keyboard'}
                    style={{ flex: 1 }}
                    behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
                    enabled={Platform.OS === 'ios' || isKeyboardVisible}
                    keyboardVerticalOffset={0}
                >
                    <View style={[styles.quickPanel, { backgroundColor: colors.card, borderColor: colors.border }]}>
                        <Text style={[styles.quickTitle, { color: colors.textSecondary }]}>
                            {isCollector ? t('ecobot.collectorCommands') : t('ecobot.helpfulShortcuts')}
                        </Text>
                        <View style={styles.quickGrid}>
                            {quickActions.map(action => (
                                <TouchableOpacity
                                    key={action.label}
                                    style={[styles.quickAction, { backgroundColor: colors.backgroundSecondary, borderColor: colors.border }]}
                                    onPress={() => handleQuickAction(action)}
                                    disabled={isStreaming}
                                >
                                    <Ionicons name={action.icon} size={16} color={colors.primary} />
                                    <Text style={[styles.quickActionText, { color: colors.text }]}>{action.label}</Text>
                                </TouchableOpacity>
                            ))}
                        </View>
                    </View>

                    <FlatList
                        ref={flatListRef}
                        data={messages}
                        keyExtractor={item => item.id}
                        contentContainerStyle={styles.listContent}
                        style={{ flex: 1 }}
                        onContentSizeChange={() => flatListRef.current?.scrollToEnd({ animated: true })}
                        renderItem={({ item }) => <MessageBubble item={item} colors={colors} t={t} />}
                        removeClippedSubviews={false}
                    />

                    {suggestions.length > 0 && (
                        <View style={styles.suggestionsWrapper}>
                            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.suggestionsContainer}>
                                {suggestions.map(s => (
                                    <TouchableOpacity
                                        key={s}
                                        style={[styles.suggestionChip, { backgroundColor: colors.card, borderColor: colors.border }]}
                                        onPress={() => handleSend(s)}
                                        disabled={isStreaming}
                                    >
                                        <Ionicons name="chatbubble-ellipses-outline" size={15} color={colors.primary} />
                                        <Text style={[styles.suggestionText, { color: colors.primary }]}>{s}</Text>
                                    </TouchableOpacity>
                                ))}
                            </ScrollView>
                        </View>
                    )}

                    <View style={[styles.inputContainer, { paddingBottom: Math.max(insets.bottom, 5), backgroundColor: colors.card, borderTopColor: colors.border }]}>
                        <TextInput
                            ref={inputRef}
                            style={[styles.input, { backgroundColor: colors.backgroundSecondary, color: colors.text }]}
                            value={inputText}
                            onChangeText={setInputText}
                            placeholder={isCollector ? t('ecobot.collectorPlaceholder') : t('ecobot.contributorPlaceholder')}
                            placeholderTextColor={colors.textTertiary}
                            onSubmitEditing={() => handleSend()}
                            editable={!isStreaming}
                        />
                        <TouchableOpacity
                            style={[styles.sendBtn, { backgroundColor: colors.primary, opacity: isStreaming ? 0.5 : 1 }]}
                            onPress={() => handleSend()}
                            disabled={isStreaming}
                        >
                            <Ionicons name={isStreaming ? 'ellipsis-horizontal' : 'send'} size={20} color={colors.textInverse} />
                        </TouchableOpacity>

                        <TouchableOpacity
                            style={[styles.sendBtn, { backgroundColor: isRecording ? colors.error : colors.backgroundSecondary, marginLeft: 8 }]}
                            onPress={handleVoiceRecord}
                            disabled={isStreaming}
                        >
                            <Ionicons name={isRecording ? 'stop' : 'mic'} size={20} color={isRecording ? colors.textInverse : colors.primary} />
                        </TouchableOpacity>
                    </View>
                </KeyboardAvoidingView>
            </View>
        </Modal>
    );
}
