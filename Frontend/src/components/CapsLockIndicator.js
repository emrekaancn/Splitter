import React, { useState, useEffect } from 'react';
import { Text, View, StyleSheet } from 'react-native';
import { theme } from '../theme.js';

export const CapsLockIndicator = ({ isVisible }) => {
  if (!isVisible) return null;

  return (
    <View style={styles.container}>
      <Text style={styles.icon}>⇪</Text>
      <Text style={styles.text}>Caps Lock Açık</Text>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 4,
    paddingHorizontal: 4,
  },
  icon: {
    fontSize: 12,
    color: theme.accent,
    marginRight: 4,
  },
  text: {
    fontSize: 11,
    color: theme.accent,
    fontWeight: '500',
  },
});
