import { useChat } from '@ai-sdk/react';
import { page } from '@putnami/web';
import { useState } from 'react';

export default page().render(function ChatPage() {
  const { messages, sendMessage, status } = useChat();
  const [input, setInput] = useState('');
  return (
    <div>
      <div data-testid='status'>{status}</div>
      {messages.map((m) => (
        <div key={m.id} data-testid={`msg-${m.role}`}>
          {m.parts.map((p, i) => (p.type === 'text' ? <span key={i}>{p.text}</span> : null))}
        </div>
      ))}
      <input data-testid='input' value={input} onChange={(e) => setInput(e.target.value)} />
      <button data-testid='send' type='button' onClick={() => { sendMessage({ text: input }); setInput(''); }}>send</button>
    </div>
  );
});
