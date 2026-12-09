import React, { useState } from 'react';
import { CheckCircle2, ChevronDown, Mail, MapPin, MessageCircle, Phone, Upload } from 'lucide-react';
import { apiFetch } from '../../utils/api.ts';
import { buildWhatsAppLink } from '../../utils/format.ts';
import { formatPhoneInput } from '../../utils/validators.ts';
import { BRAND_BANNER_IMAGE, MascotWorker } from '../../components/BrandMark.tsx';

export function QuotePage({ settings }: { settings: Record<string, any> }) {
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [itemsText, setItemsText] = useState(()=>{try{return sessionStorage.getItem('dc-quote-calculation')||''}catch{return ''}});
  const [message, setMessage] = useState('');
  const [fileName, setFileName] = useState('');
  const [attachmentBase64, setAttachmentBase64] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const [err, setErr] = useState('');
  const [loading, setLoading] = useState(false);

  const handleFileChange = (file?: File | null) => {
    setErr('');
    if (!file) {
      setFileName('');
      setAttachmentBase64(null);
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setErr('O arquivo anexo deve ter no máximo 5 MB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      setFileName(file.name);
      setAttachmentBase64(typeof reader.result === 'string' ? reader.result : null);
    };
    reader.readAsDataURL(file);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr('');
    setLoading(true);
    try {
      await apiFetch('/api/public/quotes', {
        method: 'POST',
        body: JSON.stringify({
          customer_name: name,
          phone,
          email,
          items_text: itemsText,
          message,
          attachment_name: fileName || null,
          attachment_base64: attachmentBase64,
        }),
      });
      setSent(true);
      try { sessionStorage.removeItem('dc-quote-calculation'); } catch {}
    } catch (e2) {
      setErr(e2 instanceof Error ? e2.message : 'Erro ao enviar orçamento.');
    } finally {
      setLoading(false);
    }
  };

  const whatsapp = settings.company?.whatsapp || '5511912848698';

  return (
    <div className="max-w-4xl mx-auto px-4 py-10">
      <div className="bg-[var(--cor-branco)] border border-[var(--cor-borda)] rounded-[8px] p-6 sm:p-8">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-[var(--cor-borda)] mb-6">
          <div>
            <h1 className="text-2xl sm:text-3xl font-bold">
              <span className="font-display uppercase text-[var(--cor-primaria)]">ORÇAMENTO</span> de Obra
            </h1>
            <p className="text-sm text-[var(--cor-texto-suave)] mt-1">
              Envie sua lista de materiais ou anexo e receba nossa cotação completa pelo WhatsApp.
            </p>
          </div>
          <div className="flex justify-center sm:justify-end">
            <MascotWorker size={84} className="shrink-0" />
          </div>
        </div>

        {sent ? (
          <div className="text-center py-8 space-y-4">
            <CheckCircle2 className="w-12 h-12 text-[var(--cor-sucesso)] mx-auto" />
            <h2 className="text-xl font-bold">Orçamento enviado com sucesso!</h2>
            <p className="text-sm text-[var(--cor-texto-suave)] max-w-md mx-auto">
              Nossa equipe comercial já recebeu sua relação de materiais e entrará em contato pelo WhatsApp informado.
            </p>
            <a
              href={buildWhatsAppLink(whatsapp, `Olá! Acabei de enviar um orçamento de obra no site em nome de ${name}.`)}
              target="_blank"
              rel="noreferrer"
              className="h-11 px-6 rounded-[8px] bg-[#22A559] text-white text-sm font-semibold inline-flex items-center gap-2"
            >
              <MessageCircle className="w-4 h-4" /> Agilizar no WhatsApp
            </a>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            {err && <div className="p-3 rounded bg-[var(--cor-erro)]/10 text-xs text-[var(--cor-erro)] font-medium">{err}</div>}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-semibold mb-1">Nome / Construtora *</label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full h-11 px-3 rounded-[8px] border border-[var(--cor-borda)] text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">WhatsApp *</label>
                <input
                  type="text"
                  required
                  value={phone}
                  onChange={(e) => setPhone(formatPhoneInput(e.target.value))}
                  placeholder="(11) 99999-9999"
                  className="w-full h-11 px-3 rounded-[8px] border border-[var(--cor-borda)] text-sm tabular-nums"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">E-mail</label>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full h-11 px-3 rounded-[8px] border border-[var(--cor-borda)] text-sm"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1">Lista de Materiais *</label>
              <textarea
                required
                rows={5}
                value={itemsText}
                onChange={(e) => setItemsText(e.target.value)}
                placeholder="Ex.: 40 sacos de cimento CP-II 50kg, 25 caixas de porcelanato 60x60, 2 latas de tinta branca 18L..."
                className="w-full p-3 rounded-[8px] border border-[var(--cor-borda)] text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1">Anexar foto da lista ou PDF (opcional, até 5 MB)</label>
              <label className="h-11 px-4 rounded-[8px] border border-dashed border-[var(--cor-borda)] bg-[var(--cor-fundo)] flex items-center gap-2 text-xs font-medium cursor-pointer hover:border-[var(--cor-primaria)]">
                <Upload className="w-4 h-4 text-[var(--cor-primaria)]" />
                <span>{fileName || 'Selecionar arquivo (PDF, PNG, JPG ou WEBP)'}</span>
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp,.pdf"
                  className="hidden"
                  onChange={(e) => handleFileChange(e.target.files?.[0])}
                />
              </label>
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1">Observações / Prazo de entrega desejado</label>
              <input
                type="text"
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder="Ex.: Entrega no bairro Vila Industrial na sexta-feira"
                className="w-full h-11 px-3 rounded-[8px] border border-[var(--cor-borda)] text-sm"
              />
            </div>

            <button
              type="submit"
              disabled={loading}
              className="h-12 px-8 rounded-[8px] bg-[var(--cor-primaria)] hover:bg-[var(--cor-primaria-hover)] text-white font-semibold text-sm cursor-pointer"
            >
              {loading ? 'Enviando...' : 'Enviar Lista para Orçamento'}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}

export function AboutPage() {
  return (
    <div className="max-w-5xl mx-auto px-4 py-10 space-y-8">
      <div className="bg-[var(--cor-grafite)] text-white rounded-[12px] overflow-hidden grid grid-cols-1 md:grid-cols-2 items-center border border-white/10 shadow-lg">
        <div className="p-6 sm:p-8 space-y-4">
          <h1 className="text-3xl font-bold">
            <span className="font-display uppercase text-[var(--cor-amarelo)]">DEPÓSITO CONSTRUIR</span>
          </h1>
          <p className="text-sm text-[#D0D5D9] leading-relaxed">
            Da fundação ao acabamento, somos parceiros de engenheiros, mestres de obras, eletricistas, encanadores e famílias que constroem e reformam com qualidade.
          </p>
          <p className="text-sm text-[#D0D5D9] leading-relaxed">
            Unimos estoque amplo à pronta entrega, atendimento técnico no balcão e tecnologia integrada para garantir preço justo e entrega pontual no canteiro.
          </p>
        </div>
        <div className="p-4 sm:p-6 bg-[#23272A] h-full flex items-center justify-center">
          <div className="w-full aspect-video rounded-[8px] overflow-hidden border border-white/10">
            <img
              src={BRAND_BANNER_IMAGE}
              alt="Placa oficial Depósito Construir — Da fundação ao acabamento"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover object-center"
            />
          </div>
        </div>
      </div>
    </div>
  );
}

export function ContactPage({ settings }: { settings: Record<string, any> }) {
  const company = settings.company || {};
  const addressText = company.address || 'Endereço a confirmar com a loja';
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [sending, setSending] = useState(false);
  const [err, setErr] = useState('');
  const [sentMsg, setSentMsg] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr('');
    setSending(true);
    try {
      const res = await apiFetch<{ message: string }>('/api/public/contact', {
        method: 'POST',
        body: JSON.stringify({ name, email, phone, subject, message }),
      });
      setSentMsg(res.message);
      setName('');
      setEmail('');
      setPhone('');
      setSubject('');
      setMessage('');
    } catch (error) {
      setErr(error instanceof Error ? error.message : 'Não foi possível enviar sua mensagem.');
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="max-w-5xl mx-auto px-4 py-10 grid grid-cols-1 md:grid-cols-2 gap-8">
      <div className="bg-[var(--cor-branco)] border border-[var(--cor-borda)] rounded-[8px] p-6 space-y-4">
        <h1 className="text-2xl font-bold">Fale Conosco</h1>
        <div className="space-y-3 text-sm">
          <div className="flex items-start gap-2.5">
            <MapPin className="w-5 h-5 text-[var(--cor-primaria)] shrink-0 mt-0.5" />
            <span>{addressText}</span>
          </div>
          <div className="flex items-center gap-2.5">
            <Phone className="w-5 h-5 text-[var(--cor-primaria)] shrink-0" />
            <span>{company.phone || 'Telefone não informado'}</span>
          </div>
          <div className="flex items-center gap-2.5">
            <Mail className="w-5 h-5 text-[var(--cor-primaria)] shrink-0" />
            <span>{company.email || 'E-mail não informado'}</span>
          </div>
        </div>
        <div className="h-48 rounded-[8px] bg-[var(--cor-fundo)] border border-[var(--cor-borda)] flex flex-col items-center justify-center text-center p-4 gap-2">
          <MapPin className="w-8 h-8 text-[var(--cor-primaria)]" />
          <div className="text-sm font-semibold">Depósito Construir — Loja e Centro de Distribuição</div>
          <div className="text-xs text-[var(--cor-texto-suave)]">Consulte horários e condições de acesso antes da visita.</div>
          <a
            href={company.address ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(addressText)}` : undefined}
            aria-disabled={!company.address}
            target="_blank"
            rel="noreferrer"
            className="text-xs font-semibold text-[var(--cor-primaria)] hover:underline"
          >
            Abrir rota no Google Maps
          </a>
        </div>
      </div>

      <div className="bg-[var(--cor-branco)] border border-[var(--cor-borda)] rounded-[8px] p-6">
        <h2 className="text-lg font-bold mb-4">Envie uma mensagem</h2>
        {sentMsg ? (
          <div className="space-y-3">
            <div className="p-4 rounded-[8px] bg-[var(--cor-sucesso)]/10 text-sm text-[var(--cor-sucesso)] font-medium">
              {sentMsg}
            </div>
            <button
              type="button"
              onClick={() => setSentMsg('')}
              className="text-xs font-semibold text-[var(--cor-primaria)] underline cursor-pointer"
            >
              Enviar outra mensagem
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-3">
            {err && <div className="p-3 rounded bg-[var(--cor-erro)]/10 text-xs text-[var(--cor-erro)] font-medium">{err}</div>}
            <input
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Seu nome *"
              className="w-full h-11 px-3 rounded-[8px] border border-[var(--cor-borda)] text-sm"
            />
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input
                required
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="Seu e-mail *"
                className="w-full h-11 px-3 rounded-[8px] border border-[var(--cor-borda)] text-sm"
              />
              <input
                type="text"
                value={phone}
                onChange={(e) => setPhone(formatPhoneInput(e.target.value))}
                placeholder="WhatsApp (opcional)"
                className="w-full h-11 px-3 rounded-[8px] border border-[var(--cor-borda)] text-sm tabular-nums"
              />
            </div>
            <input
              type="text"
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              placeholder="Assunto (ex.: Cotação, Entrega, Pós-venda)"
              className="w-full h-11 px-3 rounded-[8px] border border-[var(--cor-borda)] text-sm"
            />
            <textarea
              required
              rows={4}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="Como podemos ajudar? (mínimo 10 caracteres)"
              className="w-full p-3 rounded-[8px] border border-[var(--cor-borda)] text-sm"
            />
            <button
              type="submit"
              disabled={sending}
              className="h-11 px-6 rounded-[8px] bg-[var(--cor-primaria)] hover:bg-[var(--cor-primaria-hover)] text-white text-sm font-semibold cursor-pointer"
            >
              {sending ? 'Enviando...' : 'Enviar Mensagem'}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}

export function FaqPage() {
  const [openIdx, setOpenIdx] = useState<number | null>(0);
  const faqs = [
    {
      q: 'Qual o prazo para retirada na loja?',
      a: 'Após a confirmação do pagamento, seu pedido fica separado e pronto para retirada no balcão em até 2 horas úteis.',
    },
    {
      q: 'Como funciona a entrega de materiais pesados (cimento, areia, telhas)?',
      a: 'Contamos com frota própria adaptada para descarga rápida no canteiro de obras dentro da região atendida.',
    },
    {
      q: 'Posso devolver sobras de pisos ou materiais fechados?',
      a: 'Sim, caixas fechadas e produtos em embalagem original intacta podem ser trocados em até 30 dias com o cupom ou pedido.',
    },
    {
      q: 'Vocês vendem faturado para construtoras (PJ)?',
      a: 'Sim! Clientes cadastrados com limite de crédito aprovado podem comprar no faturamento ou conta corrente da loja.',
    },
  ];
  return (
    <div className="max-w-3xl mx-auto px-4 py-10">
      <h1 className="text-2xl font-bold mb-6">Dúvidas Frequentes (FAQ)</h1>
      <div className="space-y-3">
        {faqs.map((f, i) => (
          <div key={i} className="bg-[var(--cor-branco)] border border-[var(--cor-borda)] rounded-[8px] overflow-hidden">
            <button
              type="button"
              onClick={() => setOpenIdx(openIdx === i ? null : i)}
              className="w-full px-5 py-4 flex items-center justify-between text-left font-semibold text-sm cursor-pointer"
            >
              <span>{f.q}</span>
              <ChevronDown className={`w-4 h-4 transicao-padrao ${openIdx === i ? 'rotate-180' : ''}`} />
            </button>
            {openIdx === i && <div className="px-5 pb-4 text-sm text-[var(--cor-texto-suave)]">{f.a}</div>}
          </div>
        ))}
      </div>
    </div>
  );
}

export function PolicyPage({ title, content }: { title: string; content: string[] }) {
  return (
    <div className="max-w-3xl mx-auto px-4 py-10">
      <div className="bg-[var(--cor-branco)] border border-[var(--cor-borda)] rounded-[8px] p-6 sm:p-8 space-y-4">
        <h1 className="text-2xl font-bold">{title}</h1>
        {content.map((p, i) => (
          <p key={i} className="text-sm text-[var(--cor-texto)] leading-relaxed">
            {p}
          </p>
        ))}
      </div>
    </div>
  );
}

export function NotFoundPage({ onNavigate }: { onNavigate: (path: string) => void }) {
  return (
    <div className="max-w-xl mx-auto px-4 py-16 text-center flex flex-col items-center">
      <MascotWorker size={120} className="mb-4" />
      <h1 className="font-display text-5xl text-[var(--cor-primaria)] mb-2">404</h1>
      <h2 className="text-xl font-bold mb-2">Página em obra ou não encontrada</h2>
      <p className="text-sm text-[var(--cor-texto-suave)] mb-6">
        O endereço que você procurou não está disponível. Volte para a loja ou explore nosso catálogo completo.
      </p>
      <button
        type="button"
        onClick={() => onNavigate('/')}
        className="h-11 px-6 rounded-[8px] bg-[var(--cor-primaria)] text-white text-sm font-semibold cursor-pointer"
      >
        Voltar para o Início
      </button>
    </div>
  );
}
