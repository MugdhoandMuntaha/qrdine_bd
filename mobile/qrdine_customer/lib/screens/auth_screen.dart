import 'package:cupertino_ui/cupertino_ui.dart';

import '../data/api_client.dart';
import '../data/models.dart';

class AuthScreen extends StatefulWidget {
  const AuthScreen({
    super.key,
    required this.api,
    this.initialUser,
  });

  final QrDineApiClient api;
  final AuthUser? initialUser;

  @override
  State<AuthScreen> createState() => _AuthScreenState();
}

class _AuthScreenState extends State<AuthScreen> {
  int _tab = 0; // 0 = Sign In, 1 = Sign Up
  AuthUser? _user;
  bool _loading = false;
  bool _magicBusy = false;
  bool _resendBusy = false;
  String? _error;
  String? _notice;
  String? _needsConfirmEmail;

  final _nameCtrl = TextEditingController();
  final _emailCtrl = TextEditingController();
  final _phoneCtrl = TextEditingController();
  final _passCtrl = TextEditingController();

  @override
  void initState() {
    super.initState();
    _user = widget.initialUser;
  }

  @override
  void dispose() {
    _nameCtrl.dispose();
    _emailCtrl.dispose();
    _phoneCtrl.dispose();
    _passCtrl.dispose();
    super.dispose();
  }

  Future<void> _signIn() async {
    final email = _emailCtrl.text.trim();
    final pass = _passCtrl.text;
    if (email.isEmpty || pass.isEmpty) {
      setState(() => _error = 'Enter your email and password.');
      return;
    }
    setState(() {
      _loading = true;
      _error = null;
      _notice = null;
      _needsConfirmEmail = null;
    });
    try {
      final result = await widget.api.login(email: email, password: pass);
      if (!mounted) return;
      final me = result.user ?? await widget.api.fetchMe();
      setState(() {
        _user = me;
        _loading = false;
      });
      if (mounted && me != null) {
        Navigator.of(context).pop(me);
      }
    } on ApiException catch (e) {
      if (!mounted) return;
      setState(() {
        _error = e.message;
        _loading = false;
        if (e.code == 'EMAIL_NOT_CONFIRMED') {
          _needsConfirmEmail = email.toLowerCase();
        }
      });
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _error = 'Could not reach the server. Check your connection.';
        _loading = false;
      });
    }
  }

  Future<void> _signUp() async {
    final name = _nameCtrl.text.trim();
    final email = _emailCtrl.text.trim();
    final phone = _phoneCtrl.text.trim();
    final pass = _passCtrl.text;
    if (name.length < 2 || email.isEmpty || phone.length < 6 || pass.length < 8) {
      setState(() => _error = 'Fill all fields (password min. 8 chars with letter and number).');
      return;
    }
    setState(() {
      _loading = true;
      _error = null;
      _notice = null;
      _needsConfirmEmail = null;
    });
    try {
      final result = await widget.api.registerCustomer(
        fullName: name,
        email: email,
        phone: phone,
        password: pass,
      );
      if (!mounted) return;
      if (result.requiresEmailConfirmation) {
        setState(() {
          _loading = false;
          _needsConfirmEmail = email.toLowerCase();
          _notice = result.message ??
              'Check your email inbox to confirm your Supabase account before signing in.';
          _tab = 0;
        });
        return;
      }
      final me = await widget.api.fetchMe();
      if (!mounted) return;
      setState(() {
        _user = me;
        _loading = false;
      });
      if (me != null) {
        Navigator.of(context).pop(me);
      }
    } on ApiException catch (e) {
      if (!mounted) return;
      setState(() {
        _error = e.message;
        _loading = false;
      });
    } catch (_) {
      if (!mounted) return;
      setState(() {
        _error = 'Could not reach the server. Check your connection.';
        _loading = false;
      });
    }
  }

  Future<void> _sendMagicLink() async {
    final email = _emailCtrl.text.trim();
    if (email.isEmpty) {
      setState(() => _error = 'Enter your email address first.');
      return;
    }
    setState(() {
      _magicBusy = true;
      _error = null;
      _notice = null;
    });
    try {
      final msg = await widget.api.sendMagicLink(email);
      if (!mounted) return;
      setState(() {
        _magicBusy = false;
        _notice = msg;
      });
    } on ApiException catch (e) {
      if (!mounted) return;
      setState(() {
        _magicBusy = false;
        _error = e.message;
      });
    } catch (_) {
      if (!mounted) return;
      setState(() {
        _magicBusy = false;
        _error = 'Could not send sign-in link.';
      });
    }
  }

  Future<void> _resendConfirmation() async {
    final target = _needsConfirmEmail ?? _emailCtrl.text.trim().toLowerCase();
    if (target.isEmpty) return;
    setState(() {
      _resendBusy = true;
      _error = null;
      _notice = null;
    });
    try {
      final msg = await widget.api.resendConfirmation(target);
      if (!mounted) return;
      setState(() {
        _resendBusy = false;
        _notice = msg;
      });
    } on ApiException catch (e) {
      if (!mounted) return;
      setState(() {
        _resendBusy = false;
        _error = e.message;
      });
    } catch (_) {
      if (!mounted) return;
      setState(() {
        _resendBusy = false;
        _error = 'Could not resend confirmation email.';
      });
    }
  }

  Future<void> _signOut() async {
    setState(() => _loading = true);
    await widget.api.logout();
    if (!mounted) return;
    setState(() {
      _user = null;
      _loading = false;
    });
    Navigator.of(context).pop(null);
  }

  @override
  Widget build(BuildContext context) {
    final primary = CupertinoTheme.of(context).primaryColor;
    final label = CupertinoColors.label.resolveFrom(context);
    final secondary = CupertinoColors.secondaryLabel.resolveFrom(context);
    final cardBg = CupertinoColors.secondarySystemGroupedBackground.resolveFrom(context);
    final border = CupertinoColors.separator.resolveFrom(context);

    return CupertinoPageScaffold(
      navigationBar: CupertinoNavigationBar(
        middle: Text(_user != null ? 'Account' : (_tab == 0 ? 'Sign In' : 'Sign Up')),
      ),
      child: SafeArea(
        child: ListView(
          padding: const EdgeInsets.fromLTRB(20, 20, 20, 36),
          children: [
            if (_user != null) ...[
              Container(
                padding: const EdgeInsets.all(20),
                decoration: BoxDecoration(
                  color: cardBg,
                  borderRadius: BorderRadius.circular(18),
                  border: Border.all(color: border.withValues(alpha: 0.35)),
                ),
                child: Column(
                  children: [
                    Container(
                      width: 60,
                      height: 60,
                      decoration: BoxDecoration(
                        color: primary.withValues(alpha: 0.14),
                        shape: BoxShape.circle,
                      ),
                      child: Icon(CupertinoIcons.person_fill, size: 30, color: primary),
                    ),
                    const SizedBox(height: 12),
                    Text(
                      _user!.fullName,
                      style: TextStyle(
                        fontSize: 20,
                        fontWeight: FontWeight.w700,
                        color: label,
                      ),
                    ),
                    if (_user!.email != null) ...[
                      const SizedBox(height: 4),
                      Text(
                        _user!.email!,
                        style: TextStyle(fontSize: 14, color: secondary),
                      ),
                    ],
                    const SizedBox(height: 10),
                    Container(
                      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
                      decoration: BoxDecoration(
                        color: CupertinoColors.activeGreen.withValues(alpha: 0.14),
                        borderRadius: BorderRadius.circular(999),
                      ),
                      child: const Text(
                        'Signed in with Supabase Auth',
                        style: TextStyle(
                          fontSize: 12,
                          fontWeight: FontWeight.w600,
                          color: CupertinoColors.activeGreen,
                        ),
                      ),
                    ),
                    const SizedBox(height: 20),
                    SizedBox(
                      width: double.infinity,
                      child: CupertinoButton(
                        color: CupertinoColors.systemRed,
                        borderRadius: BorderRadius.circular(12),
                        onPressed: _loading ? null : _signOut,
                        child: _loading
                            ? const CupertinoActivityIndicator(color: CupertinoColors.white)
                            : const Text('Sign Out', style: TextStyle(fontWeight: FontWeight.w600)),
                      ),
                    ),
                  ],
                ),
              ),
            ] else ...[
              Center(
                child: Container(
                  padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 5),
                  decoration: BoxDecoration(
                    color: CupertinoColors.activeGreen.withValues(alpha: 0.14),
                    borderRadius: BorderRadius.circular(999),
                  ),
                  child: const Text(
                    'Supabase Auth',
                    style: TextStyle(
                      fontSize: 12,
                      fontWeight: FontWeight.w700,
                      color: CupertinoColors.activeGreen,
                    ),
                  ),
                ),
              ),
              const SizedBox(height: 16),
              CupertinoSlidingSegmentedControl<int>(
                groupValue: _tab,
                children: const {
                  0: Padding(
                    padding: EdgeInsets.symmetric(horizontal: 20, vertical: 8),
                    child: Text('Sign In', style: TextStyle(fontWeight: FontWeight.w600)),
                  ),
                  1: Padding(
                    padding: EdgeInsets.symmetric(horizontal: 20, vertical: 8),
                    child: Text('Sign Up', style: TextStyle(fontWeight: FontWeight.w600)),
                  ),
                },
                onValueChanged: (value) {
                  if (value == null) return;
                  setState(() {
                    _tab = value;
                    _error = null;
                    _notice = null;
                  });
                },
              ),
              const SizedBox(height: 18),
              if (_error != null) ...[
                Container(
                  padding: const EdgeInsets.all(12),
                  decoration: BoxDecoration(
                    color: CupertinoColors.systemRed.withValues(alpha: 0.12),
                    borderRadius: BorderRadius.circular(12),
                  ),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        _error!,
                        style: const TextStyle(
                          fontSize: 13,
                          color: CupertinoColors.systemRed,
                          fontWeight: FontWeight.w500,
                        ),
                      ),
                      if (_needsConfirmEmail != null) ...[
                        const SizedBox(height: 8),
                        CupertinoButton(
                          padding: EdgeInsets.zero,
                          minimumSize: Size.zero,
                          onPressed: _resendBusy ? null : _resendConfirmation,
                          child: Text(
                            _resendBusy ? 'Resending…' : 'Resend confirmation email',
                            style: TextStyle(
                              fontSize: 13,
                              fontWeight: FontWeight.w600,
                              color: primary,
                            ),
                          ),
                        ),
                      ],
                    ],
                  ),
                ),
                const SizedBox(height: 12),
              ],
              if (_notice != null) ...[
                Container(
                  padding: const EdgeInsets.all(12),
                  decoration: BoxDecoration(
                    color: CupertinoColors.activeGreen.withValues(alpha: 0.14),
                    borderRadius: BorderRadius.circular(12),
                  ),
                  child: Text(
                    _notice!,
                    style: const TextStyle(
                      fontSize: 13,
                      color: CupertinoColors.activeGreen,
                      fontWeight: FontWeight.w500,
                    ),
                  ),
                ),
                const SizedBox(height: 12),
              ],
              if (_tab == 1) ...[
                _fieldLabel('Full Name', secondary),
                CupertinoTextField(
                  controller: _nameCtrl,
                  placeholder: 'Ayman Chowdhury',
                  padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 12),
                  textCapitalization: TextCapitalization.words,
                ),
                const SizedBox(height: 12),
              ],
              _fieldLabel('Email Address', secondary),
              CupertinoTextField(
                controller: _emailCtrl,
                placeholder: 'you@example.com',
                keyboardType: TextInputType.emailAddress,
                autocorrect: false,
                padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 12),
              ),
              const SizedBox(height: 12),
              if (_tab == 1) ...[
                _fieldLabel('Phone Number', secondary),
                CupertinoTextField(
                  controller: _phoneCtrl,
                  placeholder: '+88017...',
                  keyboardType: TextInputType.phone,
                  padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 12),
                ),
                const SizedBox(height: 12),
              ],
              _fieldLabel('Password', secondary),
              CupertinoTextField(
                controller: _passCtrl,
                placeholder: _tab == 1 ? 'Min. 8 chars (letter + number)' : 'Enter your password',
                obscureText: true,
                padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 12),
              ),
              const SizedBox(height: 20),
              SizedBox(
                width: double.infinity,
                child: CupertinoButton.filled(
                  borderRadius: BorderRadius.circular(12),
                  onPressed: _loading ? null : (_tab == 0 ? _signIn : _signUp),
                  child: _loading
                      ? const CupertinoActivityIndicator(color: CupertinoColors.white)
                      : Text(
                          _tab == 0 ? 'Sign In' : 'Create Account',
                          style: const TextStyle(fontWeight: FontWeight.w600),
                        ),
                ),
              ),
              if (_tab == 0) ...[
                const SizedBox(height: 10),
                CupertinoButton(
                  onPressed: _magicBusy ? null : _sendMagicLink,
                  child: _magicBusy
                      ? const CupertinoActivityIndicator()
                      : const Text('Send Supabase Magic Link'),
                ),
              ],
              if (_tab == 1) ...[
                const SizedBox(height: 8),
                Text(
                  'Your account syncs across QR Dine Web and Mobile using Supabase Auth.',
                  textAlign: TextAlign.center,
                  style: TextStyle(fontSize: 12, color: secondary),
                ),
              ],
            ],
          ],
        ),
      ),
    );
  }

  Widget _fieldLabel(String text, Color color) {
    return Padding(
      padding: const EdgeInsets.only(bottom: 6, left: 2),
      child: Text(
        text,
        style: TextStyle(fontSize: 12, fontWeight: FontWeight.w600, color: color),
      ),
    );
  }
}
