import { Ionicons } from "@expo/vector-icons";
import { CameraView, useCameraPermissions } from "expo-camera";
import * as ImagePicker from "expo-image-picker";
import { useKeepAwake } from "expo-keep-awake";
import React, { useEffect, useRef, useState } from "react";
import { ActivityIndicator, Dimensions, Linking, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import Animated, {
    Easing,
    useAnimatedStyle,
    useSharedValue,
    withRepeat,
    withTiming
} from "react-native-reanimated";

import { useLanguage } from "../../contexts/LanguageContext";
import { useTheme } from "../../contexts/ThemeContext";
import type { ContributorScanPhoto } from "../../types/contributor";

const { width } = Dimensions.get("window");
const SCAN_FRAME_SIZE = width * 0.7;

interface ScannerViewProps {
    onScan: (photo: ContributorScanPhoto) => void;
    onClose: () => void;
}

export default function ScannerView({ onScan, onClose }: ScannerViewProps) {
    useKeepAwake();
    const { t } = useLanguage();
    const { colors } = useTheme();
    const [permission, requestPermission] = useCameraPermissions();
    const cameraRef = useRef<CameraView>(null);
    const [cameraReady, setCameraReady] = useState(false);
    const [isScanning, setIsScanning] = useState(false);

    // Animation for the scanning line
    const translateY = useSharedValue(0);

    useEffect(() => {
        translateY.value = withRepeat(
            withTiming(SCAN_FRAME_SIZE, {
                duration: 2000,
                easing: Easing.linear,
            }),
            -1, // Infinite repeat
            false // Do not reverse
        );
    }, [translateY]);

    useEffect(() => {
        if (permission && !permission.granted && permission.canAskAgain) {
            requestPermission();
        }
    }, [permission, requestPermission]);

    const animatedStyle = useAnimatedStyle(() => ({
        transform: [{ translateY: translateY.value }],
    }));

    const handleTakePicture = async () => {
        if (cameraRef.current && cameraReady) {
            setIsScanning(true);
            try {
                const photo = await cameraRef.current.takePictureAsync({
                    base64: true,
                    quality: 0.5,
                });
                onScan(photo);
            } catch (error) {
                console.error("Failed to take picture:", error);
                setIsScanning(false);
            }
        }
    };

    const handlePickImage = async () => {
        if (isScanning) return;
        setIsScanning(true);
        try {
            const result = await ImagePicker.launchImageLibraryAsync({
                mediaTypes: ['images'],
                allowsEditing: false,
                quality: 0.5,
                base64: true,
            });

            if (!result.canceled && result.assets[0].base64) {
                onScan(result.assets[0]);
            } else {
                setIsScanning(false);
            }
        } catch (error) {
            console.error("Error picking image:", error);
            setIsScanning(false);
        }
    };

    if (!permission) {
        // Camera permissions are still loading
        return <View />;
    }

    if (!permission.granted) {
        // Camera permissions are not granted yet
        return (
            <View style={styles.container}>
                <TouchableOpacity onPress={onClose} style={[styles.closeButton, { position: 'absolute', top: 50, right: 20, zIndex: 10 }]}>
                    <Ionicons name="close" size={30} color="#fff" />
                </TouchableOpacity>

                <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', padding: 20 }}>
                    <Text style={{ color: 'white', textAlign: 'center', marginBottom: 20, fontSize: 16 }}>
                        {t('scanner.permissionRequired')}
                    </Text>

                    {permission.canAskAgain ? (
                        <TouchableOpacity onPress={requestPermission} style={[styles.permissionButton, { backgroundColor: colors.primary }]}>
                            <Text style={styles.permissionButtonText}>{t('actions.grantPermission')}</Text>
                        </TouchableOpacity>
                    ) : (
                        <TouchableOpacity onPress={() => Linking.openSettings()} style={[styles.permissionButton, { backgroundColor: colors.primary }]}>
                            <Text style={styles.permissionButtonText}>{t('actions.openSettings')}</Text>
                        </TouchableOpacity>
                    )}

                    <TouchableOpacity onPress={handlePickImage} style={styles.permissionGalleryButton} disabled={isScanning}>
                        <Ionicons name="images-outline" size={20} color="#fff" />
                        <Text style={styles.permissionGalleryText}>{t('scanner.chooseFromGallery')}</Text>
                    </TouchableOpacity>
                </View>
            </View>
        );
    }

    return (
        <View style={styles.container}>
            <CameraView
                style={styles.camera}
                ref={cameraRef}
                facing="back"
                onCameraReady={() => setCameraReady(true)}
                onMountError={(error) => console.error("Camera mount error:", error)}
            />

            <View style={styles.overlay}>
                {/* Top Spacer */}
                <View style={styles.maskRow}>
                    <View style={styles.scanHeaderCard}>
                        <Ionicons name="sparkles-outline" size={18} color="#A7F3D0" />
                        <Text style={styles.scanHeaderText}>{t('scanner.aiRecyclingScanner')}</Text>
                    </View>
                </View>

                {/* Middle Row: Side Spacer - Frame - Side Spacer */}
                <View style={styles.middleRow}>
                    <View style={styles.maskSide} />
                    <View style={styles.scanFrame}>
                        <View style={styles.frameGlow} />
                        <View style={[styles.corner, styles.topLeft]} />
                        <View style={[styles.corner, styles.topRight]} />
                        <View style={[styles.corner, styles.bottomLeft]} />
                        <View style={[styles.corner, styles.bottomRight]} />
                        <Animated.View style={[styles.scanLine, animatedStyle]} />
                    </View>
                    <View style={styles.maskSide} />
                </View>

                {/* Bottom Spacer */}
                <View style={[styles.maskRow, styles.bottomHintRow]}>
                    <View style={styles.helperPill}>
                        <Ionicons name="images-outline" size={14} color="#A7F3D0" />
                        <Text style={styles.helperText}>{t('scanner.galleryHint')}</Text>
                    </View>
                </View>
            </View>

            {/* Controls */}
            <View style={styles.controls}>
                <TouchableOpacity onPress={onClose} style={styles.closeButton}>
                    <Ionicons name="close" size={30} color="#fff" />
                </TouchableOpacity>

                <TouchableOpacity
                    onPress={handleTakePicture}
                    style={[styles.captureButton, { opacity: cameraReady && !isScanning ? 1 : 0.5 }]}
                    disabled={isScanning || !cameraReady}
                >
                    {isScanning ? <ActivityIndicator color="#fff" /> : <View style={styles.captureInner} />}
                </TouchableOpacity>

                <TouchableOpacity onPress={handlePickImage} style={[styles.galleryButton, isScanning && styles.disabledControl]} disabled={isScanning}>
                    <Ionicons name="images-outline" size={22} color="#064E3B" />
                    <Text style={styles.galleryLabel}>{t('scanner.gallery')}</Text>
                </TouchableOpacity>
            </View>
        </View>
    );
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: 'black',
    },
    camera: {
        ...StyleSheet.absoluteFillObject,
    },
    overlay: {
        ...StyleSheet.absoluteFillObject,
        backgroundColor: 'transparent',
    },
    maskRow: {
        flex: 1,
        backgroundColor: 'rgba(0,0,0,0.28)',
        justifyContent: 'center',
        alignItems: 'center',
    },
    bottomHintRow: {
        justifyContent: 'flex-start',
        paddingTop: 18,
    },
    middleRow: {
        height: SCAN_FRAME_SIZE,
        flexDirection: 'row',
    },
    maskSide: {
        flex: 1,
        backgroundColor: 'rgba(0,0,0,0.28)',
    },
    scanFrame: {
        width: SCAN_FRAME_SIZE,
        height: SCAN_FRAME_SIZE,
        position: 'relative',
        overflow: 'hidden', // Keep scan line inside
        borderRadius: 18,
        backgroundColor: 'rgba(0,0,0,0.08)',
    },
    frameGlow: {
        ...StyleSheet.absoluteFillObject,
        borderRadius: 18,
        borderWidth: 1,
        borderColor: 'rgba(167, 243, 208, 0.5)',
        shadowColor: '#4ADE80',
        shadowOpacity: 0.9,
        shadowRadius: 18,
        elevation: 8,
    },
    corner: {
        position: 'absolute',
        width: 30,
        height: 30,
        borderColor: '#4CAF50',
        borderWidth: 4,
    },
    topLeft: { top: 0, left: 0, borderRightWidth: 0, borderBottomWidth: 0 },
    topRight: { top: 0, right: 0, borderLeftWidth: 0, borderBottomWidth: 0 },
    bottomLeft: { bottom: 0, left: 0, borderRightWidth: 0, borderTopWidth: 0 },
    bottomRight: { bottom: 0, right: 0, borderLeftWidth: 0, borderTopWidth: 0 },

    scanLine: {
        width: '100%',
        height: 2,
        backgroundColor: '#4CAF50', // Hardcoded green for scan line is likely desired for visibility/contrast
        shadowColor: '#4CAF50',
        shadowOpacity: 0.8,
        shadowRadius: 10,
        elevation: 5,
        position: 'absolute',
        top: 0,
    },
    helperPill: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 14, backgroundColor: 'rgba(6, 78, 59, 0.72)' },
    helperText: { color: 'rgba(255,255,255,0.9)', fontSize: 12, fontWeight: '800' },
    controls: {
        position: 'absolute',
        bottom: 50,
        left: 0,
        right: 0,
        flexDirection: 'row',
        justifyContent: 'space-around',
        alignItems: 'center',
    },
    captureButton: {
        width: 80,
        height: 80,
        borderRadius: 40,
        backgroundColor: 'rgba(255,255,255,0.26)',
        justifyContent: 'center',
        alignItems: 'center',
        borderWidth: 2,
        borderColor: 'rgba(255,255,255,0.85)',
    },
    captureInner: {
        width: 60,
        height: 60,
        borderRadius: 30,
        backgroundColor: '#fff',
    },
    closeButton: {
        width: 50,
        height: 50,
        justifyContent: 'center',
        alignItems: 'center',
    },
    galleryButton: {
        minWidth: 92,
        height: 50,
        borderRadius: 16,
        backgroundColor: '#fff',
        paddingHorizontal: 12,
        justifyContent: 'center',
        alignItems: 'center',
        flexDirection: 'row',
        gap: 6,
        shadowColor: '#000',
        shadowOpacity: 0.22,
        shadowRadius: 10,
        elevation: 6,
    },
    galleryLabel: {
        color: '#064E3B',
        fontSize: 12,
        fontWeight: '900',
    },
    disabledControl: { opacity: 0.55 },
    scanHeaderCard: {
        marginTop: 54,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        borderRadius: 16,
        backgroundColor: 'rgba(6, 78, 59, 0.86)',
        paddingHorizontal: 14,
        paddingVertical: 10,
    },
    scanHeaderText: {
        color: '#fff',
        fontSize: 13,
        fontWeight: '900',
    },
    permissionButton: {
        padding: 15,
        borderRadius: 10,
        alignSelf: 'center',
    },
    permissionButtonText: {
        color: 'white',
        fontSize: 16,
        fontWeight: 'bold',
    },
    permissionGalleryButton: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        padding: 14,
        marginTop: 12,
    },
    permissionGalleryText: {
        color: '#fff',
        fontSize: 15,
        fontWeight: '700',
        textDecorationLine: 'underline',
    },
});
