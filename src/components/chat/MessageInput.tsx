import { useState } from 'react'
import { Button } from '@astryxdesign/core/Button'
import { HStack, Stack } from '@astryxdesign/core/Stack'
import { PlusIcon, PaperclipIcon } from '@/components/icons/NavIcons.tsx'

export default function MessageInput({ onSend }: { onSend: (content: string) => void }) {
  const [content, setContent] = useState('')

  const handleSend = () => {
    if (content.trim()) {
      onSend(content.trim())
      setContent('')
    }
  }

  return (
    <Stack width="100%" padding={3} gap={2} className="bg-[#1a1a1d] border-t border-[#2f3136]">
      <HStack gap={2} width="100%" className="min-w-0">
        <Button
          label="+"
          variant="ghost"
          size="sm"
          icon={<PlusIcon />}
          isIconOnly
          className="w-8 h-8 rounded-full text-[#8e9297] hover:text-[#fff] hover:bg-[#2f3136]"
        />
        <Button
          label="📎"
          variant="ghost"
          size="sm"
          icon={<PaperclipIcon />}
          isIconOnly
          className="w-8 h-8 rounded-full text-[#8e9297] hover:text-[#fff] hover:bg-[#2f3136]"
        />
        <textarea
          value={content}
          onChange={(event) => setContent(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter' && !event.shiftKey) {
              event.preventDefault()
              handleSend()
            }
          }}
          placeholder="Message #general"
          className="flex-1 bg-[#2f3136] border-[#202225] text-white rounded-lg focus:border-[#5865F2] px-3 py-2 resize-none"
          rows={1}
        />
        <Button
          label="Send"
          variant="primary"
          size="sm"
          isDisabled={!content.trim()}
          onClick={handleSend}
          className="px-4"
        />
      </HStack>
    </Stack>
  )
}
