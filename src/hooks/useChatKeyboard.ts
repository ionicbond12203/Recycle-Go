import { useEffect, useRef, useState, type ComponentRef } from 'react';
import { Keyboard, Platform, type TextInput } from 'react-native';

export function useChatKeyboard(visible: boolean) {
  const inputRef = useRef<ComponentRef<typeof TextInput>>(null);
  const [isKeyboardVisible, setIsKeyboardVisible] = useState(false);
  const [keyboardResetKey, setKeyboardResetKey] = useState(0);

  if (!visible && isKeyboardVisible) setIsKeyboardVisible(false);

  useEffect(() => {
    if (!visible || Platform.OS !== 'android') return;
    const show = Keyboard.addListener('keyboardDidShow', () => setIsKeyboardVisible(true));
    const hide = Keyboard.addListener('keyboardDidHide', () => {
      inputRef.current?.blur();
      setIsKeyboardVisible(false);
      setKeyboardResetKey(key => key + 1);
    });
    return () => {
      show.remove();
      hide.remove();
    };
  }, [visible]);

  return { inputRef, isKeyboardVisible, keyboardResetKey: visible ? keyboardResetKey : 'closed' };
}
