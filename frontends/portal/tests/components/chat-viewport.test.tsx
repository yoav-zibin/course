import React from 'react';
import {expect, jest, test} from '@jest/globals';
import {act, fireEvent, render, screen} from '@testing-library/react-native';
import {Keyboard, Platform, TextInput, View, type KeyboardEvent} from 'react-native';
import {ChatViewport} from '../../src/ui/ChatViewport';
import {Chats} from '../../src/ui/Chats';
import {Context, type AppContext} from '../../src/ui/context';

jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({top: 47, bottom: 34, left: 0, right: 0}),
}));

jest.mock('../../src/platform/storage', () => ({
  getItem: async () => null,
  setItem: async () => {},
}));
jest.mock('../../src/core/live', () => ({live:{poll:()=>()=>{}}}));

test('a match without a conversation can open its reactions from the chat inbox', async () => {
  const noop=()=>{};
  const app={
    p:{baseUrl:'https://fixture.test',account:{id:'player'},myMatches:[],actions:{}},
  } as unknown as AppContext;
  await render(<Context.Provider value={app}>
    <Chats fill initialRoom="" friend="" friendCode="" openInvite={async()=>{}} onCall={noop}
      matchNavigation={{close:noop,compact:true,fullscreen:false,toggleFullscreen:noop,
        actions:<View testID="reaction-picker"/>}}/>
  </Context.Provider>);
  expect(screen.getByRole('button',{name:'New chat'})).toBeVisible();
  expect(screen.queryByTestId('reaction-picker')).toBeNull();
  const emoji=screen.getByRole('button',{name:'Emoji'});
  await fireEvent.press(emoji);
  expect(screen.getByTestId('reaction-picker')).toBeVisible();
  await fireEvent.press(emoji);
  expect(screen.queryByTestId('reaction-picker')).toBeNull();
});

test('chat clears the native keyboard without doubling Android window resizing', async () => {
  const listeners = jest.spyOn(Keyboard, 'addListener');
  try {
    await render(<ChatViewport callHeight={0}><TextInput/></ChatViewport>);
    const viewport = () => screen.getByTestId('chat-viewport');
    const height = 844 - 47 - 34;
    await fireEvent(viewport(), 'layout', {
      persist() {}, nativeEvent: {layout: {x: 0, y: 0, width: 390, height}},
    });
    const ios = Platform.OS === 'ios';
    const notify = async (event: string) => {
      const listener = listeners.mock.calls.find(([name]) => name === event)?.[1];
      expect(listener).toBeDefined();
      await act(async () => {listener!({endCoordinates: {screenY: 516}} as KeyboardEvent);});
    };
    await notify(ios ? 'keyboardWillShow' : 'keyboardDidShow');
    expect(viewport()).toHaveStyle({paddingBottom: 47 + height - 516});
    if (!ios) {
      await fireEvent(viewport(), 'layout', {
        persist() {}, nativeEvent: {layout: {x: 0, y: 0, width: 390, height: 516 - 47}},
      });
      expect(viewport()).toHaveStyle({paddingBottom: 0});
    }
    await notify(ios ? 'keyboardWillHide' : 'keyboardDidHide');
    expect(viewport()).toHaveStyle({paddingBottom: 0});
  } finally {listeners.mockRestore();}
});
