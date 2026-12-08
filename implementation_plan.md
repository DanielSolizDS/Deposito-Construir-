# Reformulação da Identidade Visual, Logo e Enquadramento — Depósito Construir

Plano para elevar o padrão visual da marca **Depósito Construir** em todo o ecossistema (Loja Virtual, Painel ERP e PDV), unindo uma logo vetorial SVG milimetricamente fiel à placa oficial, uma mascote ilustrada em alta definição e um sistema de enquadramento e alinhamento centralizado em grade limpa.

---

## Decisões Confirmadas pelo Usuário

> [!IMPORTANT]
> As diretrizes abaixo foram confirmadas na etapa de alinhamento e orientam toda a execução deste plano:

- **Padrão de Marca (Logo + Mascote)**: Logo vetorial SVG redesenhada com fidelidade geométrica exata à placa oficial (`casinha laranja com chaminé à esquerda e plugue elétrico vazado e conectado à base`) combinada à mascote do trabalhador ilustrada em alta definição.
- **Alinhamento e Enquadramento**: Composição centralizada e enquadrada em grade limpa na tela de login do painel, nos banners da loja e nos cards de destaque.
- **Abrangência no Sistema**: Aplicação integral no cabeçalho da loja, rodapé, banners da página inicial, login do painel administrativo, tela de carregamento/PDV, estados vazios, carrinho vazio, confirmação de pedido, página 404 e favicon do navegador.

---

## 1. Visão Geral & Conceito Central

- **O que será entregue**: Substituição do símbolo vetorial atual — que apresentava chaminé invertida, pinos do plugue desconectados e traços geométricos simples na mascote — por um conjunto visual coeso, nítido em qualquer resolução e com acabamento de varejo profissional.
- **Público e Contexto**: Clientes da loja virtual (celular, tablet e PC) e operadores/gestores no Painel ERP e Frente de Caixa (PDV).
- **Valor Principal**: Fortalecer imediatamente a autoridade da marca ("*CONSTRUIR — Da fundação ao acabamento*"), eliminar desalinhamentos visuais entre ícone, tipografia e mascote, e garantir presença equilibrada nos pontos de contato críticos.

---

## 2. Experiência do Usuário & Design Visual

### Fluxo Visual & Pontos de Contato

1. **Cabeçalho e Rodapé da Loja / Topo do PDV e Sidebar ERP**: Exibição da marca composta pela nova casinha laranja vetorial alinhada opticamente ao título **CONSTRUIR** (peso pesado, caixa alta, rastreamento firme) e ao subtítulo **Da fundação ao acabamento** quando em modo expandido, mantendo a linha única sem quebras e altura enxuta no celular.
2. **Painel Esquerdo do Login Administrativo (ERP & PDV)**: Substituição do layout desalinhado por uma coluna em grade centralizada e enquadrada:
   - Bloco superior com a marca **CONSTRUIR** centralizada e emoldurada com respiro simétrico;
   - Moldura central padronizada (`1:1`) exibindo a nova mascote ilustrada em alta definição perfeitamente integrada ao fundo grafite (`#23272A`);
   - Bloco inferior com o título condensado **PAINEL ERP & PDV INTEGRADO**, descrição equilibrada e botão de retorno à loja alinhado ao mesmo eixo vertical.
3. **Banner Principal da Home & Página Institucional**: Enquadramento 16:9 limpo da placa oficial/banner institucional com contraste controlado, borda sutil (`1px`) e proporções sem cortes em celular, tablet e computador.
4. **Estados Vazios, Carrinho, Pedido Concluído e Página 404**: Uso unificado do componente de mascote com a nova ilustração em alta definição enquadrada em moldura limpa (com fallback vetorial automático caso uma imagem falhe), garantindo zero elementos quebrados.
5. **Favicon da Aba do Navegador**: Atualização do SVG embutido na página principal para replicar exatamente a nova casinha laranja (chaminé à esquerda + plugue conectado) sobre o quadrado grafite arredondado.

### Identidade Visual & Tokens do Sistema

- **Direção Estética**: Industrial moderno de varejo de materiais de construção — formas geométricas firmes, alto contraste, leitura imediata e acabamento limpo sem adornos supérfluos.
- **Paleta Oficial Aplicada**:
  - **Superfícies Estruturais**: Grafite (`#2F3438`) e Grafite Escuro (`#23272A`) para fundos de marca, header e painel de login.
  - **Destaque de Marca e Ação**: Laranja Construir (`#FF6A00`) e Hover (`#E05A00`) exclusivos da casinha e dos botões primários.
  - **Destaque Secundário**: Amarelo Capacete (`#FFC107`) para títulos de chamada no escuro, selos e totalizadores.
  - **Canvas e Divisores**: Fundo claro (`#F4F5F6`), Branco (`#FFFFFF`) e Borda (`#E1E4E6`).
- **Tipografia & Hierarquia**:
  - **Display / Títulos de Impacto**: `Anton` em caixa alta para chamadas como *"PAINEL ERP & PDV INTEGRADO"* e *"SUA OBRA, nossa solução."*
  - **Interface / Marca / Corpo**: `Poppins` (pesos `400`, `500`, `600`, `700`) com alinhamento óptico entre ícone da casa e letras maiúsculas de **CONSTRUIR**.
  - **Numeração Tabular**: `JetBrains Mono` / `tabular-nums` preservada em preços, SKUs e PDV.
- **Disciplina Espacial e Enquadramento**:
  - Regra de padding simétrico (margem externa do container $\ge$ espaçamento interno entre blocos), raio consistente de `8px` (`rounded-[8px]`), bordas finas uniformes de `1px` (sem barras laterais grossas `border-l-4`) e `text-wrap: balance` nos títulos.
  - Remoção de cápsulas/pills decorativas ao redor da marca.

---

## 3. Decisões de Produto & Trade-offs

- **Decisão 1 — Logo Vetorial SVG vs. Imagem Rasterizada no Cabeçalho**
  - *Abordagem Escolhida*: Redesenhar a casinha com plugue em **SVG puro de alta precisão** seguindo exatamente a geometria da placa oficial (chaminé à esquerda, telhado simétrico com beiral pontiagudo, plugue em "U" centralizado com cabo contínuo até a base e dois pinos paralelos alinhados ao corpo do plugue).
  - *Por quê*: Garante nitidez perfeita em telas Retina, carregamento instantâneo em `16px` (favicon), `32px` (cabeçalho mobile) e `48px+` (rodapé/login) e adaptação automática de cor entre fundo grafite e fundo claro.
  - *Alternativa Descartada*: Usar PNG recortado no cabeçalho causaria serrilhado em escalas pequenas e perda de contraste dinâmico.

- **Decisão 2 — Mascote Ilustrada em Alta Definição com Enquadramento Padronizado**
  - *Abordagem Escolhida*: Gerar uma ilustração vetorial/3D estilizada de estúdio em alta resolução (`1:1`) da mascote (trabalhador sorridente de barba curta e capacete amarelo de segurança, fiel à expressão da placa oficial) com fundo sólido em grafite escuro (`#23272A`) e acabamento em borda limpa + fallback vetorial caso o carregamento falhe.
  - *Por quê*: Eleva drasticamente o nível profissional em comparação ao boneco geométrico anterior e mantém o visual consistente entre login, carrinho vazio, confirmação de pedido e página 404.
  - *Alternativa Descartada*: Manter apenas SVG simples desenhado à mão não alcançaria o volume, iluminação e expressividade solicitados pelo usuário.

- **Decisão 3 — Grade Centralizada de Enquadramento no Login & Banners**
  - *Abordagem Escolhida*: Padronizar o painel esquerdo do login administrativo, o card do banner principal e os estados vazios com alinhamento centralizado em eixo único, altura equilibrada e molduras limpas.
  - *Por quê*: Resolve diretamente o aspecto desalinhado visto na comparação entre a logo no topo esquerdo e a mascote centralizada abaixo.

---

## 4. Arquitetura Visual & Propagação de Ativos

```
┌───────────────────────────────────────────────────────────────────────────┐
│                      ATIVOS CENTRAIS DE IDENTIDADE                        │
│                                                                           │
│  [1] Logo Vetorial Oficial (SVG)        [2] Mascote HD (1:1) + Fallback   │
│      • Casinha #FF6A00 (chaminé esq.)       • Ilustração fiel à placa     │
│      • Plugue vazado conectado à base       • Fundo #23272A / enquadrado  │
│      • Lockup CONSTRUIR + Slogan            • Suporte a tamanhos 64–160px │
└───────────────────────────────┬───────────────────────────┬───────────────┘
                                │                           │
          ┌─────────────────────┴───────┐                   │
          ▼                             ▼                   ▼
┌───────────────────┐       ┌───────────────────┐  ┌────────────────────────┐
│ ESTRUTURA GLOBAL  │       │  LOJA VIRTUAL     │  │  PAINEL ERP & PDV      │
│ • Favicon SVG     │       │ • Header & Drawer │  │ • Login em Grade Cent. │
│ • Telas de Carga  │       │ • Hero / Placa    │  │ • Sidebar / Topo PDV   │
│ • Rodapé          │       │ • Carrinho / 404  │  │ • Estados Vazios (ERP) │
└───────────────────┘       └───────────────────┘  └────────────────────────┘
```

### Estratégia de Implementação em Duas Etapas

1. **Geração em Lote de Imagem de Marca**: Utilizar a ferramenta de geração de imagem tomando a referência oficial enviada pelo usuário como base para produzir a versão de estúdio em alta definição da mascote (e, se aplicável, o recorte enquadrado da placa/emblema para destaque), garantindo iluminação uniforme e enquadramento simétrico sem cortes nas bordas do capacete.
2. **Atualização Centralizada dos Componentes de Marca**:
   - Atualizar o componente central de marca (logo SVG exata em versões compacta, padrão e centralizada + componente da mascote com imagem HD enquadrada e fallback vetorial seguro).
   - Atualizar o favicon HTML para espelhar a nova geometria da casinha com plugue.
   - Reorganizar o painel esquerdo do Login Administrativo em grade vertical centralizada, simétrica e enquadrada, além de revisar alinhamento de cabeçalhos, banners da Home, estados vazios e confirmação de pedido.
   - Validar compilação de produção, checagem de tipos (`tsc --noEmit`) e visualização final no servidor local.
