/* W9K Worlds/W9K Classes – Typbeschreibungen (Signaturen) der java.awt-/javax.swing-Teilmenge für den Compiler.
 * Implementierung: core/js/awt/awt.js und swing.js. Nicht aufgeführte Methoden/Klassen ergeben einen Compilerfehler
 * („… ist in W9K Classes nicht verfügbar“) statt stillem Fehlverhalten. */
(function () {
  'use strict';
  const { LIB, cls, parseSig } = WG.types;
  const A = 'WG.awt.';

  // ---------------- java.awt: Color / Font erweitern (Greenfoot-Varianten bleiben erhalten) ----------------
  LIB.Color.jsRef = A + 'Color'; LIB.Color.js = A + 'Color';
  LIB.Color.ctors.push(...['(int) => new WG.awt.Color($1)', '(float,float,float) => WG.awt.Color.$f($1,$2,$3)', '(float,float,float,float) => WG.awt.Color.$f($1,$2,$3,$4)', '(int,boolean) => WG.awt.Color.$rgba($1,$2)'].map(c => { const s = parseSig('void $ctor' + c); return { params: s.params, varargs: false, template: s.template }; }));
  for (const c of ['WHITE', 'LIGHT_GRAY', 'GRAY', 'DARK_GRAY', 'BLACK', 'RED', 'PINK', 'ORANGE', 'YELLOW', 'GREEN', 'MAGENTA', 'CYAN', 'BLUE']) {
    LIB.Color.fields[c].template = A + 'Color.' + c;
    const lc = c.toLowerCase().replace('_g', 'G'); LIB.Color.fields[lc] = { ...LIB.Color.fields[c], name: lc, jsName: lc, template: A + 'Color.' + c };
  }
  for (const m of ['int getRGB()', 'static Color decode(String) => WG.awt.Color.decode($1)']) { const s = parseSig(m); s.jsName = s.name; s.owner = 'Color'; s.access = 'public'; LIB.Color.methods.push(s); }
  LIB.Font.jsRef = A + 'Font'; LIB.Font.js = A + 'Font';
  LIB.Font.ctors.push({ params: parseSig('void $ctor(String,int,int)').params, varargs: false, template: null });
  for (const f of ['PLAIN', 'BOLD', 'ITALIC']) LIB.Font.fields[f] = { name: f, jsName: f, type: { name: 'int' }, isStatic: true, template: A + 'Font.' + f, isFinal: true, owner: 'Font', access: 'public' };
  for (const m of ['int getStyle()', 'String getFamily()', 'String getFontName()', 'Font deriveFont(int) => $0.$deriveStyle($1)', 'Font deriveFont(int,float)', 'float getSize2D()']) { const s = parseSig(m); s.jsName = s.name; s.owner = 'Font'; s.access = 'public'; LIB.Font.methods.push(s); }

  // ---------------- java.awt: Geometrie ----------------
  cls('Dimension', 'Object', { js: A + 'Dimension', ctors: ['()', '(int,int)', '(Dimension)'], fields: ['int width', 'int height'], methods: ['double getWidth()', 'double getHeight()', 'Dimension getSize()', 'void setSize(int,int)', 'void setSize(Dimension)', 'boolean equals(Object)', 'String toString()'] });
  cls('Point', 'Object', { js: A + 'Point', ctors: ['()', '(int,int)', '(Point)'], fields: ['int x', 'int y'], methods: ['double getX()', 'double getY()', 'Point getLocation()', 'void setLocation(int,int)', 'void setLocation(Point)', 'void move(int,int)', 'void translate(int,int)', 'double distance(Point)', 'double distance(double,double)', 'boolean equals(Object)', 'String toString()'] });
  cls('Shape', 'Object', { js: A + 'RectangularShape', isInterface: true, methods: ['Rectangle getBounds()', 'boolean contains(double,double)', 'boolean contains(Point2D)', 'boolean intersects(double,double,double,double)'] });
  cls('Rectangle', 'Object', { js: A + 'Rectangle', interfaces: ['Shape'], ctors: ['()', '(int,int,int,int)', '(int,int)', '(Rectangle)', '(Point,Dimension)', '(Point)', '(Dimension)'], fields: ['int x', 'int y', 'int width', 'int height'],
    methods: ['double getX()', 'double getY()', 'double getWidth()', 'double getHeight()', 'Point getLocation()', 'Dimension getSize()', 'Rectangle getBounds()', 'void setBounds(int,int,int,int)', 'void setBounds(Rectangle)', 'void setLocation(int,int)', 'void setLocation(Point)', 'void setSize(int,int)', 'void setSize(Dimension)', 'void translate(int,int)',
      'double getCenterX()', 'double getCenterY()', 'double getMinX()', 'double getMinY()', 'double getMaxX()', 'double getMaxY()', 'boolean isEmpty()', 'boolean contains(int,int)', 'boolean contains(Point)', 'boolean contains(Rectangle)', 'boolean contains(int,int,int,int)', 'boolean intersects(Rectangle)', 'Rectangle intersection(Rectangle)', 'Rectangle union(Rectangle)', 'void grow(int,int)', 'boolean equals(Object)', 'String toString()'] });
  cls('Insets', 'Object', { js: A + 'Insets', ctors: ['(int,int,int,int)'], fields: ['int top', 'int left', 'int bottom', 'int right'], methods: ['String toString()'] });
  cls('Polygon', 'Object', { js: A + 'Polygon', interfaces: ['Shape'], ctors: ['()', '(int[],int[],int)'], fields: ['int[] xpoints', 'int[] ypoints', 'int npoints'], methods: ['void addPoint(int,int)', 'void reset()', 'void translate(int,int)', 'Rectangle getBounds()', 'boolean contains(int,int)', 'boolean contains(Point)', 'boolean contains(double,double)'] });
  // java.awt.geom
  const shape2d = ['double getX()', 'double getY()', 'double getWidth()', 'double getHeight()', 'double getMinX()', 'double getMinY()', 'double getMaxX()', 'double getMaxY()', 'double getCenterX()', 'double getCenterY()', 'boolean isEmpty()', 'void setFrame(double,double,double,double)', 'void setFrameFromCenter(double,double,double,double)', 'Rectangle getBounds()', 'Rectangle2D getBounds2D()', 'boolean contains(double,double)', 'boolean contains(Point2D)', 'boolean intersects(double,double,double,double)', 'String toString()'];
  cls('RectangularShape', 'Object', { js: A + 'RectangularShape', isAbstract: true, interfaces: ['Shape'], methods: shape2d });
  for (const n of ['Rectangle2D', 'Ellipse2D']) {
    cls(n, 'RectangularShape', { js: A + n, isAbstract: true, methods: n === 'Rectangle2D' ? ['boolean intersects(Rectangle2D)'] : [] });
    cls(n + '.Double', n, { js: A + n, ctors: ['()', '(double,double,double,double)'] });
    cls(n + '.Float', n, { js: A + n, ctors: ['()', '(float,float,float,float)'] });
  }
  cls('Point2D', 'Object', { js: A + 'Point2D', isAbstract: true, methods: ['double getX()', 'double getY()', 'void setLocation(double,double)', 'void setLocation(Point2D)', 'double distance(Point2D)', 'double distance(double,double)', 'boolean equals(Object)', 'String toString()'] });
  cls('Point2D.Double', 'Point2D', { js: A + 'Point2D', ctors: ['()', '(double,double)'], fields: ['double x', 'double y'] });
  cls('Point2D.Float', 'Point2D', { js: A + 'Point2D', ctors: ['()', '(float,float)'], fields: ['float x', 'float y'] });
  cls('Line2D', 'Object', { js: A + 'Line2D', isAbstract: true, interfaces: ['Shape'], methods: ['double getX1()', 'double getY1()', 'double getX2()', 'double getY2()', 'Point2D getP1()', 'Point2D getP2()', 'void setLine(double,double,double,double)', 'Rectangle getBounds()', 'String toString()'] });
  cls('Line2D.Double', 'Line2D', { js: A + 'Line2D', ctors: ['()', '(double,double,double,double)', '(Point2D,Point2D)'], fields: ['double x1', 'double y1', 'double x2', 'double y2'] });
  cls('Line2D.Float', 'Line2D', { js: A + 'Line2D', ctors: ['()', '(float,float,float,float)'] });
  cls('Stroke', 'Object', { js: A + 'BasicStroke', isInterface: true });
  cls('BasicStroke', 'Object', { js: A + 'BasicStroke', interfaces: ['Stroke'], ctors: ['()', '(float)', '(float,int,int)'], fields: ['static int CAP_BUTT => 0', 'static int CAP_ROUND => 1', 'static int CAP_SQUARE => 2', 'static int JOIN_MITER => 0', 'static int JOIN_ROUND => 1', 'static int JOIN_BEVEL => 2'], methods: ['float getLineWidth()'] });
  cls('RenderingHints', 'Object', { js: A + 'RenderingHints', fields: ['KEY_ANTIALIASING', 'VALUE_ANTIALIAS_ON', 'VALUE_ANTIALIAS_OFF', 'KEY_TEXT_ANTIALIASING', 'VALUE_TEXT_ANTIALIAS_ON', 'KEY_RENDERING', 'VALUE_RENDER_QUALITY', 'KEY_STROKE_CONTROL', 'VALUE_STROKE_PURE'].map(k => `static Object ${k} => "${k}"`) });
  cls('Image', 'Object', { js: A + 'Image', isAbstract: true, methods: ['int getWidth(Object) => $0.getWidth()', 'int getHeight(Object) => $0.getHeight()', 'Graphics getGraphics()', 'Image getScaledInstance(int,int,int) => $0.getScaledInstance($1,$2)'], fields: ['static int SCALE_DEFAULT => 1', 'static int SCALE_FAST => 2', 'static int SCALE_SMOOTH => 4'] });
  cls('BufferedImage', 'Image', { js: A + 'BufferedImage', ctors: ['(int,int,int)'], fields: ['static int TYPE_INT_RGB => 1', 'static int TYPE_INT_ARGB => 2'], methods: ['int getWidth()', 'int getHeight()', 'Graphics2D createGraphics()', 'int getRGB(int,int)', 'void setRGB(int,int,int)'] });
  cls('ImageObserver', 'Object', { js: 'rt.JObject', isInterface: true });
  cls('FontMetrics', 'Object', { js: A + 'FontMetrics', methods: ['int stringWidth(String)', 'int charWidth(char)', 'int getHeight()', 'int getAscent()', 'int getDescent()', 'int getLeading()', 'int getMaxAscent()', 'int getMaxDescent()', 'Font getFont()', 'Rectangle2D getStringBounds(String,Graphics) => $0.getStringBounds($1)'] });
  cls('Graphics', 'Object', {
    js: A + 'Graphics', isAbstract: true,
    methods: ['void setColor(Color)', 'Color getColor()', 'void setFont(Font)', 'Font getFont()', 'FontMetrics getFontMetrics()', 'FontMetrics getFontMetrics(Font)', 'void translate(int,int)',
      'void drawLine(int,int,int,int)', 'void drawRect(int,int,int,int)', 'void fillRect(int,int,int,int)', 'void clearRect(int,int,int,int)', 'void drawOval(int,int,int,int)', 'void fillOval(int,int,int,int)',
      'void drawArc(int,int,int,int,int,int)', 'void fillArc(int,int,int,int,int,int)', 'void drawRoundRect(int,int,int,int,int,int)', 'void fillRoundRect(int,int,int,int,int,int)',
      'void drawPolygon(int[],int[],int)', 'void drawPolygon(Polygon)', 'void fillPolygon(int[],int[],int)', 'void fillPolygon(Polygon)', 'void drawPolyline(int[],int[],int)',
      'void drawString(String,int,int)', 'void drawChars(char[],int,int,int,int)', 'boolean drawImage(Image,int,int,ImageObserver)', 'boolean drawImage(Image,int,int,int,int,ImageObserver)', 'boolean drawImage(Image,int,int,Color,ImageObserver) => $0.drawImage($1,$2,$3)',
      'void setClip(int,int,int,int)', 'void clipRect(int,int,int,int)', 'Shape getClip()', 'Rectangle getClipBounds()', 'Graphics create()', 'void dispose()', 'void setPaintMode() => undefined', 'void setXORMode(Color) => undefined', 'String toString()'],
  });
  cls('Graphics2D', 'Graphics', {
    js: A + 'Graphics2D', isAbstract: true,
    methods: ['void draw(Shape)', 'void fill(Shape)', 'void setStroke(Stroke)', 'Stroke getStroke()', 'void setPaint(Color)', 'Color getPaint()', 'void setBackground(Color)', 'Color getBackground()',
      'void setRenderingHint(Object,Object)', 'Object getRenderingHint(Object)', 'void rotate(double)', 'void rotate(double,double,double)', 'void scale(double,double)', 'void translate(double,double)',
      'void drawString(String,float,float)', 'boolean drawImage(Image,int,int,ImageObserver)', 'void drawRenderedImage(Image,Object) => $0.drawImage($1,0,0)', 'void setClip(Shape) => $0.setClip($1)'],
  });
  cls('Toolkit', 'Object', { js: A + 'Toolkit', isAbstract: true, methods: ['static Toolkit getDefaultToolkit() => WG.awt.Toolkit.getDefaultToolkit()', 'Dimension getScreenSize()', 'int getScreenResolution()', 'void beep()', 'void sync()', 'Image getImage(String) => (new WG.awt.ImageIcon($1)).getImage()'] });

  // ---------------- Ereignisse / Listener ----------------
  cls('EventObject', 'Object', { js: A + 'EventObject', ctors: ['(Object)'], methods: ['Object getSource()', 'String toString()'] });
  cls('AWTEvent', 'EventObject', { js: A + 'AWTEvent', isAbstract: true, methods: ['int getID()'] });
  cls('ActionEvent', 'AWTEvent', { js: A + 'ActionEvent', ctors: ['(Object,int,String)', '(Object,int,String,int)', '(Object,int,String,long,int)'], fields: ['static int ACTION_PERFORMED => 1001'], methods: ['String getActionCommand()', 'long getWhen()', 'int getModifiers()', 'String paramString()'] });
  cls('ChangeEvent', 'EventObject', { js: A + 'ChangeEvent', ctors: ['(Object)'] });
  cls('ListSelectionEvent', 'EventObject', { js: A + 'ChangeEvent', methods: ['boolean getValueIsAdjusting() => false'] });
  cls('ItemEvent', 'AWTEvent', { js: A + 'ChangeEvent', fields: ['static int SELECTED => 1', 'static int DESELECTED => 2'], methods: ['Object getItem() => ($0.getSource().getSelectedItem ? $0.getSource().getSelectedItem() : $0.getSource())', 'int getStateChange() => ($0.getSource().isSelected && !$0.getSource().isSelected() ? 2 : 1)'] });
  const listener = (name, pkg, method) => { cls(name, 'Object', { js: 'rt.JObject', isInterface: true, methods: [method] }); const d = LIB[name]; d.isFunctional = true; d.methods[0].template = `rt.$callFn($0,"${d.methods[0].name}",$1)`; d.pkg = pkg; };
  listener('ActionListener', 'java.awt.event', 'void actionPerformed(ActionEvent)');
  listener('ChangeListener', 'javax.swing.event', 'void stateChanged(ChangeEvent)');
  listener('ItemListener', 'java.awt.event', 'void itemStateChanged(ItemEvent)');
  listener('ListSelectionListener', 'javax.swing.event', 'void valueChanged(ListSelectionEvent)');
  cls('EventListener', 'Object', { js: 'rt.JObject', isInterface: true });

  // ---------------- Komponenten ----------------
  cls('LayoutManager', 'Object', { js: A + 'LayoutManager', isInterface: true });
  cls('FlowLayout', 'Object', { js: A + 'FlowLayout', interfaces: ['LayoutManager'], ctors: ['()', '(int)', '(int,int,int)'], fields: ['static int LEFT => 0', 'static int CENTER => 1', 'static int RIGHT => 2', 'static int LEADING => 3', 'static int TRAILING => 4'], methods: ['void setAlignment(int)', 'int getAlignment()', 'void setHgap(int)', 'void setVgap(int)', 'int getHgap()', 'int getVgap()'] });
  cls('BorderLayout', 'Object', { js: A + 'BorderLayout', interfaces: ['LayoutManager'], ctors: ['()', '(int,int)'], fields: ['NORTH', 'SOUTH', 'EAST', 'WEST', 'CENTER', 'PAGE_START', 'PAGE_END', 'LINE_START', 'LINE_END'].map(k => `static String ${k} => WG.awt.BorderLayout.${k}`), methods: ['void setHgap(int)', 'void setVgap(int)', 'int getHgap()', 'int getVgap()'] });
  cls('GridLayout', 'Object', { js: A + 'GridLayout', interfaces: ['LayoutManager'], ctors: ['()', '(int,int)', '(int,int,int,int)'], methods: ['void setRows(int)', 'void setColumns(int)', 'int getRows()', 'int getColumns()', 'void setHgap(int)', 'void setVgap(int)'] });
  cls('BoxLayout', 'Object', { js: A + 'BoxLayout', interfaces: ['LayoutManager'], ctors: ['(Container,int)'], fields: ['static int X_AXIS => 0', 'static int Y_AXIS => 1', 'static int LINE_AXIS => 2', 'static int PAGE_AXIS => 3'] });
  cls('Border', 'Object', { js: A + 'Border', isInterface: true, methods: ['Insets getBorderInsets(Component) => $0.getBorderInsets()'] });
  for (const [n, c] of [['EmptyBorder', ['(int,int,int,int)', '(Insets)']], ['LineBorder', ['(Color)', '(Color,int)', '(Color,int,boolean)']], ['EtchedBorder', ['()', '(int)']], ['BevelBorder', ['(int)']], ['TitledBorder', ['(String)', '(Border,String)']], ['CompoundBorder', ['(Border,Border)']]])
    cls(n, 'Object', { js: A + n, interfaces: ['Border'], ctors: c, methods: n === 'TitledBorder' ? ['void setTitle(String)', 'String getTitle()'] : n === 'LineBorder' ? ['Color getLineColor()', 'int getThickness()'] : [] });
  LIB.EtchedBorder.fields.RAISED = { name: 'RAISED', jsName: 'RAISED', type: { name: 'int' }, isStatic: true, template: '0', isFinal: true, owner: 'EtchedBorder', access: 'public' }; LIB.EtchedBorder.fields.LOWERED = { ...LIB.EtchedBorder.fields.RAISED, name: 'LOWERED', jsName: 'LOWERED', template: '1' };
  LIB.BevelBorder.fields.RAISED = { ...LIB.EtchedBorder.fields.RAISED, owner: 'BevelBorder' }; LIB.BevelBorder.fields.LOWERED = { ...LIB.EtchedBorder.fields.LOWERED, owner: 'BevelBorder' };
  cls('BorderFactory', 'Object', { js: A + 'BorderFactory', methods: ['static Border createEmptyBorder() => WG.awt.BorderFactory.createEmptyBorder()', 'static Border createEmptyBorder(int,int,int,int) => WG.awt.BorderFactory.createEmptyBorder($1,$2,$3,$4)', 'static Border createLineBorder(Color) => WG.awt.BorderFactory.createLineBorder($1)', 'static Border createLineBorder(Color,int) => WG.awt.BorderFactory.createLineBorder($1,$2)', 'static Border createLineBorder(Color,int,boolean) => WG.awt.BorderFactory.createLineBorder($1,$2,$3)',
    'static TitledBorder createTitledBorder(String) => WG.awt.BorderFactory.createTitledBorder($1)', 'static TitledBorder createTitledBorder(Border,String) => WG.awt.BorderFactory.createTitledBorder($1,$2)', 'static Border createEtchedBorder() => WG.awt.BorderFactory.createEtchedBorder(0)', 'static Border createEtchedBorder(int) => WG.awt.BorderFactory.createEtchedBorder($1)', 'static Border createRaisedBevelBorder() => WG.awt.BorderFactory.createRaisedBevelBorder()', 'static Border createLoweredBevelBorder() => WG.awt.BorderFactory.createLoweredBevelBorder()', 'static Border createBevelBorder(int) => WG.awt.BorderFactory.createBevelBorder($1)',
    'static Border createCompoundBorder(Border,Border) => WG.awt.BorderFactory.createCompoundBorder($1,$2)', 'static Border createMatteBorder(int,int,int,int,Color) => WG.awt.BorderFactory.createMatteBorder($1,$2,$3,$4,$5)'] });
  cls('Icon', 'Object', { js: A + 'Icon', isInterface: true, methods: ['int getIconWidth()', 'int getIconHeight()', 'void paintIcon(Component,Graphics,int,int)'] });
  cls('ImageIcon', 'Object', { js: A + 'ImageIcon', interfaces: ['Icon'], ctors: ['(String)', '(String,String)', '(Image)', '(Image,String)'], methods: ['int getIconWidth()', 'int getIconHeight()', 'Image getImage()', 'String getDescription()', 'void setDescription(String)', 'int getImageLoadStatus()', 'String toString()'] });
  cls('SwingConstants', 'Object', { js: 'rt.JObject', isInterface: true, fields: Object.entries({ CENTER: 0, TOP: 1, LEFT: 2, BOTTOM: 3, RIGHT: 4, NORTH: 1, NORTH_EAST: 2, EAST: 3, SOUTH_EAST: 4, SOUTH: 5, SOUTH_WEST: 6, WEST: 7, NORTH_WEST: 8, HORIZONTAL: 0, VERTICAL: 1, LEADING: 10, TRAILING: 11, NEXT: 12, PREVIOUS: 13 }).map(([k, v]) => `static int ${k} => ${v}`) });
  cls('WindowConstants', 'Object', { js: 'rt.JObject', isInterface: true, fields: ['static int DO_NOTHING_ON_CLOSE => 0', 'static int HIDE_ON_CLOSE => 1', 'static int DISPOSE_ON_CLOSE => 2', 'static int EXIT_ON_CLOSE => 3'] });

  cls('Component', 'Object', {
    js: A + 'Component', isAbstract: true, interfaces: ['ImageObserver'],
    methods: ['void setBounds(int,int,int,int)', 'void setBounds(Rectangle)', 'void setLocation(int,int)', 'void setLocation(Point)', 'void setSize(int,int)', 'void setSize(Dimension)', 'int getX()', 'int getY()', 'int getWidth()', 'int getHeight()', 'Dimension getSize()', 'Point getLocation()', 'Rectangle getBounds()', 'Point getLocationOnScreen()',
      'void setPreferredSize(Dimension)', 'Dimension getPreferredSize()', 'void setMinimumSize(Dimension)', 'Dimension getMinimumSize()', 'void setMaximumSize(Dimension)', 'Dimension getMaximumSize()', 'boolean isPreferredSizeSet()',
      'void setVisible(boolean)', 'boolean isVisible()', 'boolean isShowing()', 'boolean isDisplayable()', 'void setEnabled(boolean)', 'boolean isEnabled()', 'void setFont(Font)', 'Font getFont()', 'FontMetrics getFontMetrics(Font)',
      'void setForeground(Color)', 'Color getForeground()', 'void setBackground(Color)', 'Color getBackground()', 'void setName(String)', 'String getName()', 'void setCursor(Object)', 'void setFocusable(boolean)', 'boolean isFocusable()',
      'void requestFocus()', 'boolean requestFocusInWindow()', 'boolean hasFocus()', 'boolean isFocusOwner()', 'Container getParent()', 'void repaint()', 'void revalidate()', 'void validate()', 'void invalidate()', 'void doLayout()',
      'void paint(Graphics)', 'void update(Graphics)', 'void paintAll(Graphics)', 'Graphics getGraphics()', 'Image createImage(int,int)', 'Toolkit getToolkit()', 'boolean contains(int,int)', 'boolean contains(Point)', 'String toString()'],
  });
  cls('Container', 'Component', {
    js: A + 'Container',
    methods: ['Component add(Component)', 'Component add(Component,int)', 'void add(Component,Object)', 'void add(Component,Object,int)', 'Component add(String,Component)', 'void remove(Component)', 'void remove(int)', 'void removeAll()',
      'Component[] getComponents()', 'Component getComponent(int)', 'int getComponentCount()', 'Component getComponentAt(int,int)', 'Component getComponentAt(Point)', 'boolean isAncestorOf(Component)', 'void setLayout(LayoutManager)', 'LayoutManager getLayout()', 'Insets getInsets()', 'void paintComponents(Graphics)'],
  });
  cls('JComponent', 'Container', {
    js: A + 'JComponent', isAbstract: true, interfaces: ['SwingConstants'], protectedMethods: ['paintComponent', 'paintBorder', 'paintChildren'],
    methods: ['void setBorder(Border)', 'Border getBorder()', 'void setOpaque(boolean)', 'boolean isOpaque()', 'void setToolTipText(String)', 'String getToolTipText()', 'void paintComponent(Graphics)', 'void paintBorder(Graphics)', 'void paintChildren(Graphics)', 'void repaint(int,int,int,int)', 'void repaint(long,int,int,int,int) => $0.repaint()',
      'void setAlignmentX(float)', 'void setAlignmentY(float)', 'float getAlignmentX()', 'float getAlignmentY()', 'void setDoubleBuffered(boolean)', 'void putClientProperty(Object,Object)', 'Object getClientProperty(Object)', 'Container getTopLevelAncestor()', 'void updateUI()', 'void grabFocus()', 'void setInheritsPopupMenu(boolean)'],
  });
  cls('JPanel', 'JComponent', { js: A + 'JPanel', ctors: ['()', '(LayoutManager)', '(boolean) => new WG.awt.JPanel()', '(LayoutManager,boolean) => new WG.awt.JPanel($1)'] });
  cls('JLabel', 'JComponent', { js: A + 'JLabel', ctors: ['()', '(String)', '(String,int)', '(Icon)', '(Icon,int)', '(String,Icon,int)'], methods: ['void setText(String)', 'String getText()', 'void setIcon(Icon)', 'Icon getIcon()', 'void setHorizontalAlignment(int)', 'int getHorizontalAlignment()', 'void setVerticalAlignment(int)', 'int getVerticalAlignment()', 'void setHorizontalTextPosition(int)', 'void setVerticalTextPosition(int)', 'void setIconTextGap(int)', 'void setLabelFor(Component)', 'void setDisplayedMnemonic(char)'] });
  cls('AbstractButton', 'JComponent', { js: A + 'AbstractButton', isAbstract: true, methods: ['void addActionListener(ActionListener)', 'void removeActionListener(ActionListener)', 'void addChangeListener(ChangeListener)', 'void removeChangeListener(ChangeListener)', 'void setText(String)', 'String getText()', 'void setActionCommand(String)', 'String getActionCommand()', 'void setIcon(Icon)', 'Icon getIcon()', 'void setSelected(boolean)', 'boolean isSelected()', 'void setMnemonic(char)', 'void setMnemonic(int)',
    'void setHorizontalAlignment(int)', 'void setVerticalAlignment(int)', 'void setHorizontalTextPosition(int)', 'void setVerticalTextPosition(int)', 'void setMargin(Insets)', 'void setFocusPainted(boolean)', 'void setBorderPainted(boolean)', 'void setContentAreaFilled(boolean)', 'void setRolloverEnabled(boolean)', 'void doClick()'] });
  cls('JButton', 'AbstractButton', { js: A + 'JButton', ctors: ['()', '(String)', '(Icon)', '(String,Icon)'], methods: ['void setDefaultCapable(boolean)'] });
  cls('JToggleButton', 'AbstractButton', { js: A + 'JToggleButton', ctors: ['()', '(String)', '(String,boolean)'], methods: ['void addItemListener(ItemListener)', 'void removeItemListener(ItemListener)'] });
  cls('JCheckBox', 'JToggleButton', { js: A + 'JCheckBox', ctors: ['()', '(String)', '(String,boolean)'] });
  cls('JRadioButton', 'JToggleButton', { js: A + 'JRadioButton', ctors: ['()', '(String)', '(String,boolean)'] });
  cls('ButtonGroup', 'Object', { js: A + 'ButtonGroup', ctors: ['()'], methods: ['void add(AbstractButton)', 'void remove(AbstractButton)', 'void clearSelection()', 'int getButtonCount()', 'Iterator<AbstractButton> getElements()', 'AbstractButton getSelection()', 'boolean isSelected(AbstractButton)', 'void setSelected(AbstractButton,boolean)'] });
  cls('JTextComponent', 'JComponent', { js: A + 'JTextComponent', isAbstract: true, methods: ['void setText(String)', 'String getText()', 'void setEditable(boolean)', 'boolean isEditable()', 'void selectAll()', 'void select(int,int)', 'void setCaretPosition(int)', 'int getCaretPosition()', 'String getSelectedText()', 'void replaceSelection(String)', 'void cut()', 'void copy()', 'void paste()', 'void setMargin(Insets)', 'void setCaretColor(Color)', 'void setSelectionColor(Color)', 'void setDisabledTextColor(Color)'] });
  cls('JTextField', 'JTextComponent', { js: A + 'JTextField', ctors: ['()', '(String)', '(int)', '(String,int)'], methods: ['void setColumns(int)', 'int getColumns()', 'void setHorizontalAlignment(int)', 'void addActionListener(ActionListener)', 'void removeActionListener(ActionListener)', 'void setActionCommand(String)'] });
  cls('JPasswordField', 'JTextField', { js: A + 'JPasswordField', ctors: ['()', '(String)', '(int)', '(String,int)'], methods: ['char[] getPassword()', 'void setEchoChar(char)', 'char getEchoChar()'] });
  cls('JTextArea', 'JTextComponent', { js: A + 'JTextArea', ctors: ['()', '(String)', '(int,int)', '(String,int,int)'], methods: ['void append(String)', 'void insert(String,int)', 'void replaceRange(String,int,int)', 'void setLineWrap(boolean)', 'boolean getLineWrap()', 'void setWrapStyleWord(boolean)', 'void setRows(int)', 'int getRows()', 'void setColumns(int)', 'int getColumns()', 'int getLineCount()', 'void setTabSize(int)', 'int getLineStartOffset(int)'] });
  cls('ListModel', 'Object', { js: A + 'DefaultListModel', isInterface: true, typeParams: ['E'], methods: ['int getSize()', 'E getElementAt(int)'] });
  cls('DefaultListModel', 'Object', { js: A + 'DefaultListModel', typeParams: ['E'], interfaces: ['ListModel'], ctors: ['()'], methods: ['void addElement(E)', 'void add(int,E)', 'void insertElementAt(E,int)', 'boolean removeElement(Object)', 'void removeElementAt(int)', 'E remove(int)', 'void removeAllElements()', 'void clear()', 'E get(int)', 'E elementAt(int)', 'E set(int,E)', 'void setElementAt(E,int)', 'int size()', 'boolean isEmpty()', 'boolean contains(Object)', 'int indexOf(Object)', 'int lastIndexOf(Object)', 'E firstElement()', 'E lastElement()', 'Object[] toArray()', 'Iterator<E> elements()', 'String toString()'] });
  cls('JComboBox', 'JComponent', { js: A + 'JComboBox', typeParams: ['E'], ctors: ['()', '(Object[])', '(Vector<E>)'], methods: ['void addItem(E)', 'void insertItemAt(E,int)', 'void removeItem(Object)', 'void removeItemAt(int)', 'void removeAllItems()', 'int getItemCount()', 'E getItemAt(int)', 'Object getSelectedItem()', 'int getSelectedIndex()', 'void setSelectedIndex(int)', 'void setSelectedItem(Object)', 'void setEditable(boolean)', 'boolean isEditable()', 'void setMaximumRowCount(int)', 'void addActionListener(ActionListener)', 'void removeActionListener(ActionListener)', 'void addItemListener(ItemListener)', 'void removeItemListener(ItemListener)'] });
  cls('ListSelectionModel', 'Object', { js: A + 'ListSelectionModel', isInterface: true, fields: ['static int SINGLE_SELECTION => 0', 'static int SINGLE_INTERVAL_SELECTION => 1', 'static int MULTIPLE_INTERVAL_SELECTION => 2'] });
  cls('JList', 'JComponent', { js: A + 'JList', typeParams: ['E'], ctors: ['()', '(Object[])', '(ListModel<E>)', '(Vector<E>)'], methods: ['void setModel(ListModel<E>)', 'ListModel<E> getModel()', 'void setListData(Object[])', 'void setListData(Vector<E>)', 'int getSelectedIndex()', 'E getSelectedValue()', 'int[] getSelectedIndices()', 'List<E> getSelectedValuesList()', 'void setSelectedIndex(int)', 'void setSelectedIndices(int[])', 'void setSelectedValue(Object,boolean) => $0.setSelectedValue($1)', 'void clearSelection()', 'boolean isSelectionEmpty()', 'boolean isSelectedIndex(int)', 'void setSelectionMode(int)', 'int getSelectionMode()', 'void setVisibleRowCount(int)', 'int getVisibleRowCount()', 'void ensureIndexIsVisible(int)', 'void setLayoutOrientation(int)', 'void setFixedCellWidth(int)', 'void setFixedCellHeight(int)', 'void addListSelectionListener(ListSelectionListener)', 'void removeListSelectionListener(ListSelectionListener)', 'void setSelectionBackground(Color)', 'void setSelectionForeground(Color)'] });
  cls('JViewport', 'Object', { js: A + 'JViewport', methods: ['Component getView()', 'void setView(Component)', 'Point getViewPosition()', 'void setViewPosition(Point)', 'Dimension getExtentSize()', 'Dimension getViewSize()'] });
  cls('JScrollBar', 'Object', { js: A + 'JScrollBar', methods: ['int getValue()', 'void setValue(int)', 'int getMaximum()', 'int getMinimum()', 'void setUnitIncrement(int)', 'void setBlockIncrement(int)'] });
  cls('JScrollPane', 'JComponent', { js: A + 'JScrollPane', ctors: ['()', '(Component)', '(Component,int,int)', '(int,int)'], fields: ['static int VERTICAL_SCROLLBAR_AS_NEEDED => 20', 'static int VERTICAL_SCROLLBAR_NEVER => 21', 'static int VERTICAL_SCROLLBAR_ALWAYS => 22', 'static int HORIZONTAL_SCROLLBAR_AS_NEEDED => 30', 'static int HORIZONTAL_SCROLLBAR_NEVER => 31', 'static int HORIZONTAL_SCROLLBAR_ALWAYS => 32'],
    methods: ['void setViewportView(Component)', 'JViewport getViewport()', 'void setVerticalScrollBarPolicy(int)', 'void setHorizontalScrollBarPolicy(int)', 'JScrollBar getVerticalScrollBar()', 'JScrollBar getHorizontalScrollBar()', 'void setViewportBorder(Border)', 'void setColumnHeaderView(Component)', 'void setRowHeaderView(Component)', 'void setWheelScrollingEnabled(boolean)'] });
  cls('ScrollPaneConstants', 'Object', { js: 'rt.JObject', isInterface: true, fields: LIB.JScrollPane.fields && Object.keys(LIB.JScrollPane.fields).map(k => `static int ${k} => ${LIB.JScrollPane.fields[k].template}`) });
  cls('JSlider', 'JComponent', { js: A + 'JSlider', ctors: ['()', '(int)', '(int,int)', '(int,int,int)', '(int,int,int,int)'], fields: ['static int HORIZONTAL => 0', 'static int VERTICAL => 1'], methods: ['int getValue()', 'void setValue(int)', 'int getMinimum()', 'void setMinimum(int)', 'int getMaximum()', 'void setMaximum(int)', 'void setOrientation(int)', 'int getOrientation()', 'void setMajorTickSpacing(int)', 'void setMinorTickSpacing(int)', 'int getMajorTickSpacing()', 'void setPaintTicks(boolean)', 'void setPaintLabels(boolean)', 'void setPaintTrack(boolean)', 'void setSnapToTicks(boolean)', 'void setInverted(boolean)', 'boolean getValueIsAdjusting()', 'void setExtent(int)', 'int getExtent()', 'void addChangeListener(ChangeListener)', 'void removeChangeListener(ChangeListener)'] });
  cls('JProgressBar', 'JComponent', { js: A + 'JProgressBar', ctors: ['()', '(int,int)'], methods: ['int getValue()', 'void setValue(int)', 'int getMinimum()', 'void setMinimum(int)', 'int getMaximum()', 'void setMaximum(int)', 'void setStringPainted(boolean)', 'boolean isStringPainted()', 'void setString(String)', 'String getString()', 'double getPercentComplete()', 'void setIndeterminate(boolean)', 'void setOrientation(int)', 'void setBorderPainted(boolean)', 'void addChangeListener(ChangeListener)', 'void removeChangeListener(ChangeListener)'] });

  // ---------------- Fenster ----------------
  cls('Window', 'Container', {
    js: A + 'Window', isAbstract: true,
    methods: ['void pack()', 'void setLocationRelativeTo(Component)', 'void setLocationByPlatform(boolean)', 'void dispose()', 'void toFront()', 'void toBack()', 'boolean isActive()', 'boolean isFocused()', 'void setAlwaysOnTop(boolean)', 'boolean isAlwaysOnTop()', 'void setOpacity(float)', 'void setIconImage(Image)', 'void setIconImages(List<Image>)', 'Window getOwner()', 'void setFocusableWindowState(boolean)', 'void show()', 'void hide()'],
  });
  cls('Frame', 'Window', {
    js: A + 'Frame', ctors: ['()', '(String)'], fields: ['static int NORMAL => 0', 'static int ICONIFIED => 1', 'static int MAXIMIZED_HORIZ => 2', 'static int MAXIMIZED_VERT => 4', 'static int MAXIMIZED_BOTH => 6'],
    methods: ['void setTitle(String)', 'String getTitle()', 'void setResizable(boolean)', 'boolean isResizable()', 'void setUndecorated(boolean)', 'boolean isUndecorated()', 'void setExtendedState(int)', 'int getExtendedState()', 'void setState(int)', 'int getState()', 'void setMaximizedBounds(Rectangle)'],
  });
  cls('JFrame', 'Frame', {
    js: A + 'JFrame', ctors: ['()', '(String)'], interfaces: ['WindowConstants'],
    methods: ['Container getContentPane()', 'void setContentPane(Container)', 'void setDefaultCloseOperation(int)', 'int getDefaultCloseOperation()', 'void setJMenuBar(Object)', 'JComponent getRootPane()', 'static void setDefaultLookAndFeelDecorated(boolean) => undefined'],
  });
  cls('JOptionPane', 'JComponent', {
    js: A + 'JOptionPane',
    fields: Object.entries({ ERROR_MESSAGE: 0, INFORMATION_MESSAGE: 1, WARNING_MESSAGE: 2, QUESTION_MESSAGE: 3, PLAIN_MESSAGE: -1, YES_NO_OPTION: 0, YES_NO_CANCEL_OPTION: 1, OK_CANCEL_OPTION: 2, DEFAULT_OPTION: -1, YES_OPTION: 0, NO_OPTION: 1, CANCEL_OPTION: 2, OK_OPTION: 0, CLOSED_OPTION: -1 }).map(([k, v]) => `static int ${k} => (${v})`),
    methods: ['static void showMessageDialog(Component,Object) => WG.awt.JOptionPane.showMessageDialog($1,$2)', 'static void showMessageDialog(Component,Object,String,int) => WG.awt.JOptionPane.showMessageDialog($1,$2,$3,$4)', 'static void showMessageDialog(Component,Object,String,int,Icon) => WG.awt.JOptionPane.showMessageDialog($1,$2,$3,$4)'],
  });
  cls('SwingUtilities', 'Object', { js: A + 'SwingUtilities', methods: ['static void invokeLater(Runnable) => WG.awt.SwingUtilities.invokeLater($1)', 'static void invokeAndWait(Runnable) => WG.awt.SwingUtilities.invokeAndWait($1)', 'static boolean isEventDispatchThread() => true', 'static void updateComponentTreeUI(Component) => undefined', 'static Window getWindowAncestor(Component) => WG.awt.SwingUtilities.getWindowAncestor($1)', 'static Component getRoot(Component) => WG.awt.SwingUtilities.getRoot($1)'] });
  cls('EventQueue', 'Object', { js: A + 'EventQueue', methods: ['static void invokeLater(Runnable) => WG.awt.SwingUtilities.invokeLater($1)', 'static void invokeAndWait(Runnable) => WG.awt.SwingUtilities.invokeAndWait($1)', 'static boolean isDispatchThread() => true'] });
  cls('UIManager', 'Object', { js: A + 'UIManager', methods: ['static void setLookAndFeel(String) => undefined', 'static void setLookAndFeel(Object) => undefined', 'static String getSystemLookAndFeelClassName() => WG.awt.UIManager.getSystemLookAndFeelClassName()', 'static String getCrossPlatformLookAndFeelClassName() => WG.awt.UIManager.getCrossPlatformLookAndFeelClassName()', 'static Object put(Object,Object) => null', 'static Object get(Object) => WG.awt.UIManager.get($1)', 'static Color getColor(Object) => WG.awt.UIManager.getColor($1)', 'static Font getFont(Object) => WG.awt.UIManager.getFont($1)', 'static Object getLookAndFeel() => null', 'static Object[] getInstalledLookAndFeels() => []'] });
  for (const [n, s] of [['UnsupportedLookAndFeelException', 'Exception'], ['ClassNotFoundException', 'Exception'], ['InstantiationException', 'Exception'], ['IllegalAccessException', 'Exception']]) cls(n, s, { js: 'rt.' + n, ctors: ['()', '(String)'] });

  // Bekannte, (noch) nicht umgesetzte Klassen → verständliche Compilermeldung statt „nicht gefunden“
  WG.UNSUPPORTED_LIB_TYPES = new Map();
  const unsup = (pkg, names) => { for (const n of names.split(' ')) WG.UNSUPPORTED_LIB_TYPES.set(n, pkg); };
  unsup('javax.swing', 'JTable JMenuBar JMenu JMenuItem JCheckBoxMenuItem JRadioButtonMenuItem JPopupMenu JTabbedPane JDialog JFileChooser JColorChooser JTree JSpinner JToolBar JSplitPane JInternalFrame JDesktopPane JSeparator JEditorPane JTextPane JFormattedTextField JLayeredPane JRootPane JToolTip JWindow JApplet Timer SpinnerNumberModel DefaultComboBoxModel KeyStroke Box AbstractAction Action');
  unsup('java.awt', 'GridBagLayout GridBagConstraints CardLayout SpringLayout Canvas Panel Frame Dialog Applet Button Label TextField TextArea Checkbox Choice Scrollbar MenuBar Menu MenuItem Cursor GradientPaint TexturePaint AlphaComposite Robot Desktop SystemTray');
  unsup('java.awt.event', 'MouseListener MouseAdapter MouseEvent MouseMotionListener MouseWheelListener MouseWheelEvent KeyListener KeyAdapter KeyEvent WindowListener WindowAdapter WindowEvent FocusListener FocusAdapter FocusEvent ComponentListener ComponentAdapter ComponentEvent InputEvent');
  unsup('javax.swing.event', 'DocumentListener DocumentEvent MenuListener MenuEvent TableModelListener TreeSelectionListener');
  unsup('javax.swing.table', 'TableModel DefaultTableModel AbstractTableModel JTableHeader TableColumn');
  unsup('javax.swing.text', 'Document PlainDocument DefaultStyledDocument');
  unsup('javax.imageio', 'ImageIO');
  unsup('java.awt.geom', 'AffineTransform Arc2D RoundRectangle2D Path2D GeneralPath QuadCurve2D CubicCurve2D Area');
  unsup('javax.sound.sampled', 'Clip AudioSystem AudioInputStream');
  unsup('java.io', 'File FileReader FileWriter BufferedReader BufferedWriter PrintWriter FileInputStream FileOutputStream InputStreamReader');
  unsup('java.net, Netzwerk – geplant', 'Socket ServerSocket InetAddress InetSocketAddress URL URI HttpURLConnection URLConnection DatagramSocket DatagramPacket SocketException UnknownHostException ConnectException SocketTimeoutException');
  WG.UNSUPPORTED_LIB_TYPES.delete('Frame'); // Frame ist umgesetzt

  // Von diesen Klassen dürfen Schülerklassen erben (JS-Implementierung ruft überschriebene Methoden wie paint/paintComponent auf)
  for (const n of ['Component', 'Container', 'JComponent', 'JPanel', 'JLabel', 'JButton', 'JToggleButton', 'JCheckBox', 'JRadioButton', 'JTextField', 'JTextArea', 'JPasswordField', 'JComboBox', 'JList', 'JScrollPane', 'JSlider', 'JProgressBar', 'Window', 'Frame', 'JFrame', 'DefaultListModel', 'EventObject', 'ActionEvent', 'Dimension', 'Point', 'Rectangle', 'Polygon', 'FlowLayout', 'BorderLayout', 'GridLayout', 'ImageIcon', 'EmptyBorder', 'LineBorder', 'Font', 'Color']) if (LIB[n]) LIB[n].subclassable = true;

  // Paketnamen für getClass().getName() / Fehlermeldungen
  const PKG = { 'java.awt': ['Color', 'Font', 'Dimension', 'Point', 'Rectangle', 'Insets', 'Polygon', 'Shape', 'Stroke', 'BasicStroke', 'RenderingHints', 'Image', 'FontMetrics', 'Graphics', 'Graphics2D', 'Toolkit', 'Component', 'Container', 'LayoutManager', 'FlowLayout', 'BorderLayout', 'GridLayout', 'Window', 'Frame', 'AWTEvent', 'EventQueue'],
    'java.awt.geom': ['RectangularShape', 'Rectangle2D', 'Ellipse2D', 'Point2D', 'Line2D'], 'java.awt.image': ['BufferedImage', 'ImageObserver'], 'java.awt.event': ['ActionEvent', 'ActionListener', 'ItemEvent', 'ItemListener'],
    'javax.swing.event': ['ChangeEvent', 'ChangeListener', 'ListSelectionEvent', 'ListSelectionListener'], 'javax.swing.border': ['Border', 'EmptyBorder', 'LineBorder', 'EtchedBorder', 'BevelBorder', 'TitledBorder', 'CompoundBorder'], 'javax.swing.text': ['JTextComponent'], 'java.util': ['EventObject', 'EventListener'] };
  for (const [pkg, names] of Object.entries(PKG)) for (const n of names) if (LIB[n]) LIB[n].pkg = pkg;
  for (const n of Object.keys(LIB)) if (!LIB[n].pkg && /^(J[A-Z]|Box|Button|Default|Swing|Window|UIManager|Icon|Image|ListModel|ListSelection|ScrollPane)/.test(n)) LIB[n].pkg = 'javax.swing';
})();
