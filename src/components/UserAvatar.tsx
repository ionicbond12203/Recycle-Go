import React from 'react';
import { Image, StyleSheet, Text, View, type ImageStyle, type StyleProp, type ViewStyle } from 'react-native';

interface UserAvatarProps {
  uri?: string | null;
  name?: string | null;
  /** Size and shape come from here (width/height/borderRadius), same as the Image it replaces. */
  style: StyleProp<ImageStyle>;
  backgroundColor?: string;
  textColor?: string;
}

/**
 * Shows the user's photo, or their initial when there is none.
 * Replaces the old pravatar.cc fallback, which showed a random stranger's face.
 */
export default function UserAvatar({
  uri,
  name,
  style,
  backgroundColor = '#E2E8F0',
  textColor = '#475569',
}: UserAvatarProps) {
  if (uri) return <Image source={{ uri }} style={style} />;

  const flat = StyleSheet.flatten(style) ?? {};
  const size = typeof flat.width === 'number' ? flat.width : 48;
  const initial = name?.trim().charAt(0).toUpperCase() || '?';

  return (
    <View style={[flat as ViewStyle, styles.placeholder, { backgroundColor }]}>
      <Text style={{ color: textColor, fontSize: Math.round(size * 0.42), fontWeight: '700' }}>{initial}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  placeholder: { alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
});
